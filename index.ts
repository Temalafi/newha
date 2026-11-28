/**
 * Hawiya Guard SDK: the only module screens call to submit a verification.
 * The SDK gathers evidence (photos, challenge video, motion, device checks, hashes, signature);
 * the SERVER decides. The app never decides approval and never sees scores or reasons.
 */
import { api } from "../api";
import { ApiError, type Metadata } from "../api/types";
import { INSTITUTIONS } from "../config";
import { useApp, saveSession } from "../state/store";
import { checkDevice } from "./device";
import { checkJpeg, checkVideo, deleteFile, sha256File, signCapture, type FileProblem } from "./integrity";

export { newChallenge, STEP_LABEL, STEP_HINT, TIMELINE, type Challenge } from "./challenge";
export { MotionRecorder } from "./motion";
export { checkDevice } from "./device";
export { simulateFaceOnly } from "./simulation";

export class SubmitError extends Error {
  constructor(
    public readonly reason: "missing" | "device_blocked" | "new_selfie_needed" | "abandoned" | FileProblem,
    message: string,
  ) {
    super(message);
  }
}

/** The server flags a challenge older than 5 minutes; keep a margin for upload and processing. */
const MAX_CAPTURE_AGE_MS = 4 * 60 * 1000;

/** Throw away the recorded selfie; the customer must record again with a fresh challenge. */
function discardSelfie(): void {
  const sel = useApp.getState().selfie;
  if (sel && !sel.fromGallery) deleteFile(sel.videoUri);
  deleteFile(sel?.frameUri);
  useApp.getState().set({ selfie: null });
}

export async function submitVerification(): Promise<string> {
  const s = useApp.getState();
  const gen = s.appGen;
  const sel = s.selfie;
  if (!s.idFrontUri || !s.idBackUri || !sel || !/^\d{10}$/.test(s.nationalId)) {
    throw new SubmitError("missing", "capture incomplete");
  }
  if (Date.now() - sel.challenge.issuedAt > MAX_CAPTURE_AGE_MS) {
    discardSelfie();
    throw new SubmitError("new_selfie_needed", "challenge too old");
  }

  const device = checkDevice(s.scenario);
  if (device.blocking) throw new SubmitError("device_blocked", "device blocked");

  // 1. Validate with the same rules the server uses, so a bad file never reaches it.
  const p1 = checkJpeg(s.idFrontUri) ?? checkJpeg(s.idBackUri);
  if (p1) throw new SubmitError(p1, "bad photo");
  const v = checkVideo(sel.videoUri);
  if (v.problem) throw new SubmitError(v.problem, "bad video");

  // 2. Hash the exact bytes that will be uploaded, then sign.
  const [hFront, hBack, hVideo] = await Promise.all([
    sha256File(s.idFrontUri),
    sha256File(s.idBackUri),
    sha256File(sel.videoUri),
  ]);
  const file_hashes = { id_front: hFront, id_back: hBack, selfie_video: hVideo };
  const signature = await signCapture(file_hashes, sel.challenge.id);

  const metadata: Metadata = {
    institution_id: INSTITUTIONS[s.institution],
    flow: s.flow,
    national_id: s.nationalId,
    challenge: {
      id: sel.challenge.id,
      steps: sel.challenge.steps,
      step_timestamps: sel.stepTimestamps,
      flash_color: sel.challenge.flashColor,
      issued_at: sel.challenge.issuedAt,
    },
    device: {
      platform: device.platform,
      model: device.model,
      os_version: device.osVersion,
      is_device: device.isDevice,
      integrity_token: device.integrityToken,
      checks: device.checks,
    },
    motion_samples: sel.motion,
    file_hashes,
    signature,
    demo_scenario: s.scenario,
    ...(s.consentAt ? { consent: { version: "2026-11", accepted_at: s.consentAt } } : {}),
  };

  // 3. Upload the same files (no resize, no re-encode after hashing).
  let requestId: string;
  try {
    requestId = await api.verify(
      { idFrontUri: s.idFrontUri, idBackUri: s.idBackUri, videoUri: sel.videoUri, videoMime: v.mime },
      metadata,
    );
  } catch (e) {
    // Lost response, timeout or server error: the server may already have stored this challenge,
    // so resending the same capture would be flagged CHALLENGE_REUSED. Require a new recording.
    const ambiguous =
      e instanceof ApiError && (e.kind === "network" || e.kind === "timeout" || (e.httpStatus ?? 0) >= 500);
    if (ambiguous) {
      discardSelfie();
      throw new SubmitError("new_selfie_needed", "upload outcome unknown");
    }
    throw e;
  }

  if (useApp.getState().appGen !== gen) throw new SubmitError("abandoned", "application changed");
  useApp.getState().set({ requestId, status: "processing", retryOf: null });
  await saveSession();

  // The video is on the server now; remove the local copy. ID photos stay until approval
  // (a rejected application can still be sent back for a new selfie after an appeal).
  discardSelfie();
  return requestId;
}
