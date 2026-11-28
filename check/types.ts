/** Server-facing types. They follow the detection server contract exactly. */

export type Status = "processing" | "approved" | "review" | "flagged" | "retry_selfie" | "rejected";

export type Scenario =
  | "genuine"
  | "face_swap"
  | "replay_attack"
  | "virtual_camera"
  | "id_mismatch"
  | "rooted_device";

export type ChallengeStep = "blink" | "turn_left" | "turn_right";

export interface DeviceCheck {
  name: string;
  passed: boolean;
}

export interface MotionSample {
  t: number; // ms since the video started, same clock as step_timestamps
  alpha: number; // degrees
  beta: number;
  gamma: number;
}

export interface Metadata {
  institution_id: "hawiya-guard" | "sahl-wallet" | "darb-pay";
  flow: "new_account" | "login";
  national_id: string;
  challenge: {
    id: string;
    steps: ChallengeStep[];
    step_timestamps: number[];
    flash_color: string;
    issued_at: number;
  };
  device: {
    platform: string;
    model: string;
    os_version: string;
    is_device: boolean;
    integrity_token: string;
    checks: DeviceCheck[];
  };
  motion_samples: MotionSample[];
  file_hashes: { id_front: string; id_back: string; selfie_video: string };
  signature: string;
  demo_scenario?: Scenario;
  consent?: { version: string; accepted_at: string };
}

export interface UploadFiles {
  idFrontUri: string;
  idBackUri: string;
  videoUri: string;
  videoMime: string;
}

export interface StatusResponse {
  status: Status;
  updated_at?: string;
}

/** What went wrong, in a form the UI can turn into a calm message. Never shown raw. */
export class ApiError extends Error {
  constructor(
    public readonly kind: "network" | "timeout" | "http" | "bad_response" | "blocked_url",
    public readonly httpStatus: number | null,
    message: string,
  ) {
    super(message);
  }
}
