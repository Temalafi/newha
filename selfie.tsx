import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import * as VideoThumbnails from "expo-video-thumbnails";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import type { MotionSample } from "../src/api/types";
import { CameraPermission } from "../src/components/CameraPermission";
import { Button, H1, P, Screen } from "../src/components/ui";
import { MotionRecorder, newChallenge, STEP_HINT, STEP_LABEL, TIMELINE, type Challenge } from "../src/sdk";
import { checkVideo, deleteFile } from "../src/sdk/integrity";
import { previewMotionCheck, type RawMotion } from "../src/sdk/motion";
import { useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors, radius } from "../src/theme";

type Phase = "idle" | "countdown" | "recording" | "processing" | "done";
type Prompt = { title: string; hint?: string; badge?: string };

const IDLE: Prompt = { title: "Fit your face in the oval" };

export default function Selfie() {
  const [perm, requestPerm] = useCameraPermissions();
  const [mic, requestMic] = useMicrophonePermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(true);
  const [phase, setPhase] = useState<Phase>("idle");
  const [prompt, setPrompt] = useState<Prompt>(IDLE);
  const [flash, setFlash] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { selfie, allowGallery, retryOf, judgeView, set } = useApp();

  // One attempt at a time: timers and state from an old attempt can never touch a new one.
  const attempt = useRef(0);
  const starting = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const motion = useRef(new MotionRecorder());
  const rec = useRef<{ callAt: number; firstProgressStart: number | null; lastDurationMs: number | null; stepWalls: number[] }>(
    { callAt: 0, firstProgressStart: null, lastDurationMs: null, stepWalls: [] },
  );

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const abort = useCallback(() => {
    attempt.current += 1;
    clearTimers();
    motion.current.stop();
    try {
      cam.current?.stopRecording();
    } catch {
      // not recording
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        abort();
        setFocused(false);
        setReady(false);
        setPhase((p) => (p === "done" ? p : "idle"));
        setPrompt(IDLE);
      };
    }, [abort]),
  );

  useEffect(() => {
    // A capture appears -> show it. It disappears (submitted, discarded) -> ready to record again.
    if (selfie) setPhase("done");
    else setPhase((p) => (p === "done" ? "idle" : p));
  }, [selfie]);

  if (!perm) return null;
  if (!perm.granted)
    return <CameraPermission step={STEP.selfie} canAskAgain={perm.canAskAgain} onRequest={requestPerm} />;

  const later = (my: number, fn: () => void, ms: number) =>
    timers.current.push(
      setTimeout(() => {
        if (attempt.current === my) fn();
      }, ms),
    );

  const fail = (msg: string) => {
    abort();
    setProblem(msg);
    setPhase("idle");
    setPrompt(IDLE);
  };

  const start = async () => {
    if (starting.current) return;
    starting.current = true; // synchronous lock before the first await
    setProblem(null);
    const my = ++attempt.current;
    clearTimers();
    setPhase("countdown");
    setPrompt({ title: "Getting ready" });
    // expo-camera asks for the microphone when recording video, even though the clip is muted.
    if (!mic?.granted) await requestMic().catch(() => undefined);
    starting.current = false;
    if (attempt.current !== my) return; // the screen was left meanwhile
    const ch = newChallenge();
    setPrompt({ title: "Starting in 3" });
    later(my, () => setPrompt({ title: "Starting in 2" }), 1000);
    later(my, () => setPrompt({ title: "Starting in 1" }), 2000);
    later(my, () => void record(my, ch), 3000);
  };

  const record = async (my: number, ch: Challenge) => {
    if (!cam.current) return fail("The camera is not ready. Please try again.");
    setPhase("recording");
    setPrompt({ title: "Look straight at the camera", badge: "Get ready" });

    const showStep = (i: number) => {
      rec.current.stepWalls[i] = Date.now(); // the moment the prompt actually appears
      const s = ch.steps[i];
      setPrompt({ title: STEP_LABEL[s], hint: STEP_HINT[s], badge: `Step ${i + 1} of 3` });
    };
    later(my, () => showStep(0), TIMELINE.step1);
    later(my, () => showStep(1), TIMELINE.step2);
    later(my, () => setPrompt({ title: "Look straight at the camera", badge: "Hold still" }), TIMELINE.hold);
    later(my, () => setFlash(ch.flashColor), TIMELINE.flash);
    later(my, () => setFlash(null), TIMELINE.flash + TIMELINE.flashMs);
    later(my, () => showStep(2), TIMELINE.step3);
    later(my, () => cam.current?.stopRecording(), TIMELINE.stop);

    rec.current = { callAt: Date.now(), firstProgressStart: null, lastDurationMs: null, stepWalls: [] };
    await motion.current.start();
    if (attempt.current !== my || !cam.current) {
      motion.current.stop();
      return; // cancelled while the sensor was starting
    }
    try {
      // iOS: force H.264 ("avc1"). The default HEVC can't be read by the server without ffmpeg.
      const video = await cam.current.recordAsync({
        maxDuration: 8,
        progressUpdateInterval: 0.1,
        ...(Platform.OS === "ios" ? { codec: "avc1" as const } : {}),
      });
      const raw = motion.current.stop();
      if (attempt.current !== my) return; // abandoned
      if (!video?.uri) return fail("Recording failed. Please try again.");
      await finish(my, ch, video.uri, raw);
    } catch {
      if (attempt.current === my) fail("Recording failed. Please try again.");
    }
  };

  /** Put every timestamp on one clock: milliseconds since the video really started. */
  const finish = async (my: number, ch: Challenge, uri: string, raw: RawMotion[]) => {
    setPhase("processing");
    setFlash(null);
    const r = rec.current;
    const t0 = r.firstProgressStart ?? r.callAt;
    const durationMs = r.lastDurationMs;
    const stepTimestamps = r.stepWalls.map((w) => Math.round(w - t0));
    const samples: MotionSample[] = raw
      .map((m) => ({ t: m.wall - t0, alpha: m.alpha, beta: m.beta, gamma: m.gamma }))
      .filter((m) => m.t >= 0)
      .map((m) => ({ ...m, t: Math.round(m.t) }));

    const v = checkVideo(uri);
    const problems: string[] = [];
    if (v.problem) problems.push("video");
    if (stepTimestamps.length !== 3 || stepTimestamps.some((t, i) => t < 0 || (i > 0 && t <= stepTimestamps[i - 1])))
      problems.push("timing");
    const durS = (durationMs ?? TIMELINE.stop) / 1000;
    if (durationMs !== null && (durS < 4 || durS > 12)) problems.push("duration");
    if (samples.length / durS < 10) problems.push("motion");
    if (durationMs !== null && stepTimestamps.length === 3 && stepTimestamps[2] > durationMs + 1000)
      problems.push("timing");
    if (problems.length) {
      deleteFile(uri);
      return fail(
        problems.includes("motion")
          ? "We couldn't read your phone's motion sensor. Please hold the phone in your hand and try again."
          : "That recording didn't work. Please try again.",
      );
    }

    let frameUri: string | null = null;
    try {
      // Preview only. The server takes its own frames from the video.
      frameUri = (await VideoThumbnails.getThumbnailAsync(uri, { time: TIMELINE.hold + 300, quality: 0.7 })).uri;
    } catch {
      frameUri = null;
    }
    if (attempt.current !== my) return;
    set({
      selfie: {
        videoUri: uri,
        videoMime: v.mime,
        frameUri,
        challenge: ch,
        stepTimestamps,
        motion: samples,
        durationMs,
        fromGallery: false,
      },
    });
    setPrompt(IDLE);
    setPhase("done");
  };

  /** Demo panel only: a prepared video file stands in for a camera-injection attack. */
  const pickVideo = async () => {
    setProblem(null);
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "videos", quality: 1 });
      const a = !r.canceled ? r.assets[0] : undefined;
      if (!a) return;
      const v = checkVideo(a.uri);
      if (v.problem) return setProblem("That file is not an MP4 or MOV video under 25 MB.");
      let frameUri: string | null = null;
      try {
        frameUri = (await VideoThumbnails.getThumbnailAsync(a.uri, { time: 1000, quality: 0.7 })).uri;
      } catch {
        frameUri = null;
      }
      // No live motion and no live prompts exist for a file. That is exactly what the server should catch.
      set({
        selfie: {
          videoUri: a.uri,
          videoMime: v.mime,
          frameUri,
          challenge: newChallenge(),
          stepTimestamps: [TIMELINE.step1, TIMELINE.step2, TIMELINE.step3],
          motion: [],
          durationMs: a.duration ?? null,
          fromGallery: true,
        },
      });
    } catch {
      setProblem("The video could not be opened.");
    }
  };

  if (phase === "done" && selfie) {
    return (
      <Screen step={STEP.selfie}>
        <H1>Selfie recorded</H1>
        <View style={st.oval}>
          {selfie.frameUri ? (
            <Image source={{ uri: selfie.frameUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : null}
        </View>
        {judgeView && !selfie.fromGallery ? <MotionPreview /> : null}
        <View style={{ flex: 1 }} />
        <Button title="Continue" onPress={() => router.push("/review")} />
        <Button
          kind="ghost"
          title="Retake"
          onPress={() => {
            if (!selfie.fromGallery) deleteFile(selfie.videoUri);
            deleteFile(selfie.frameUri);
            set({ selfie: null });
            setPhase("idle");
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen step={STEP.selfie} scroll={false}>
      <H1>{retryOf ? "Record a new selfie" : "Live selfie"}</H1>
      <P muted>Hold the phone in your hand at eye level and follow the three prompts.</P>
      <View style={st.camWrap}>
        {focused ? (
          <CameraView
            ref={cam}
            style={StyleSheet.absoluteFill}
            facing="front"
            mode="video"
            mute
            videoQuality="720p"
            onCameraReady={() => setReady(true)}
            onMountError={() => setReady(false)}
            onRecordingProgress={(e) => {
              const r = rec.current;
              r.lastDurationMs = Math.round(e.duration * 1000);
              if (r.firstProgressStart === null) r.firstProgressStart = Date.now() - e.duration * 1000;
            }}
          />
        ) : null}
        <View style={st.ovalGuide} pointerEvents="none" />
        <View style={st.promptBox} pointerEvents="none">
          {prompt.badge ? <Text style={st.stepNo}>{prompt.badge}</Text> : null}
          <Text style={st.prompt}>{phase === "processing" ? "Preparing your video…" : prompt.title}</Text>
          {prompt.hint ? <Text style={st.hint}>{prompt.hint}</Text> : null}
        </View>
        {phase === "recording" ? <View style={st.recDot} /> : null}
        {flash ? <View style={[StyleSheet.absoluteFill, { backgroundColor: flash }]} pointerEvents="none" /> : null}
      </View>
      {problem ? <Text style={st.err}>{problem}</Text> : null}
      <Button
        title="Record selfie"
        onPress={() => void start()}
        disabled={!ready || phase !== "idle"}
        loading={phase === "processing"}
      />
      {allowGallery && phase === "idle" ? (
        <Button kind="ghost" title="Demo: use a video file (simulates camera injection)" onPress={() => void pickVideo()} />
      ) : null}
    </Screen>
  );
}

/** Demo view only: what the server's timing and motion checks will see. Never shown to customers. */
function MotionPreview() {
  const sel = useApp((s) => s.selfie);
  if (!sel) return null;
  const dur = sel.durationMs ?? TIMELINE.stop;
  const m = previewMotionCheck(sel.motion, sel.challenge.steps, sel.stepTimestamps, dur);
  return (
    <View style={st.debug}>
      <Text style={st.debugTitle}>DEMO VIEW · capture check</Text>
      <Text style={st.debugLine}>Video {(dur / 1000).toFixed(1)} s · steps at {sel.stepTimestamps.join(", ")} ms</Text>
      <Text style={st.debugLine}>
        Motion {m.rateHz.toFixed(1)} Hz (need 10) · turn spread {m.stdDeg.toFixed(1)}° (need 2)
      </Text>
      <Text style={[st.debugLine, { color: m.ok ? "#8FE3B0" : "#FFB4BE", fontWeight: "800" }]}>
        {m.ok ? "Motion check should pass" : "Motion check would FAIL: turn the phone with your head"}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  debug: { backgroundColor: colors.blue, borderRadius: radius, padding: 12, gap: 4 },
  debugTitle: { color: "#9FB0CF", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  debugLine: { color: "#DCE3F0", fontSize: 13 },
  camWrap: { flex: 1, borderRadius: radius, overflow: "hidden", backgroundColor: "#000" },
  ovalGuide: {
    position: "absolute",
    top: "12%",
    left: "17%",
    right: "17%",
    bottom: "22%",
    borderRadius: 999,
    borderWidth: 3,
    borderColor: "#fff",
  },
  promptBox: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 12,
    backgroundColor: "rgba(20,24,33,0.78)",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
  },
  stepNo: { color: "#C9D1E0", fontSize: 12, fontWeight: "700", marginBottom: 2 },
  prompt: { color: "#fff", fontSize: 20, fontWeight: "800", textAlign: "center" },
  hint: { color: "#DCE3F0", fontSize: 13, marginTop: 2, textAlign: "center" },
  recDot: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.red,
  },
  oval: {
    alignSelf: "center",
    width: 220,
    height: 290,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: colors.soft,
    marginTop: 10,
  },
  err: { color: colors.red, fontSize: 14 },
});
