import * as Crypto from "expo-crypto";
import type { ChallengeStep } from "../api/types";

export interface Challenge {
  id: string;
  steps: ChallengeStep[];
  flashColor: string;
  issuedAt: number;
}

export const STEP_LABEL: Record<ChallengeStep, string> = {
  blink: "Blink twice",
  turn_left: "Turn your head left",
  turn_right: "Turn your head right",
};

/** Extra hint shown under a turn prompt. Keeping the face in the oval makes the phone follow the head. */
export const STEP_HINT: Partial<Record<ChallengeStep, string>> = {
  turn_left: "Keep your face inside the oval",
  turn_right: "Keep your face inside the oval",
};

const FLASH_COLORS = ["#00ff88", "#ff3b6b", "#2f7bff", "#ffd400", "#b04cff"];

/**
 * A fresh challenge for EVERY recording (the server flags a reused id).
 * The three steps are always blink + turn_left + turn_right in a secure random order:
 * the server measures phone motion during the "turn" steps, so both turns must be there.
 */
export function newChallenge(): Challenge {
  const bytes = Crypto.getRandomBytes(4);
  const pool: ChallengeStep[] = ["blink", "turn_left", "turn_right"];
  const steps: ChallengeStep[] = [];
  for (let i = 0; i < 3; i++) steps.push(pool.splice(bytes[i] % pool.length, 1)[0]);
  return {
    id: Crypto.randomUUID(),
    steps,
    flashColor: FLASH_COLORS[bytes[3] % FLASH_COLORS.length],
    issuedAt: Date.now(),
  };
}

/**
 * Timeline, in ms after recordAsync() is called.
 * The server compares the ID photo with the selfie frame at ~57% of the video,
 * so a "look straight" hold sits between steps 2 and 3, and the clip ends at ~7.4 s.
 */
export const TIMELINE = {
  step1: 1000,
  step2: 2500,
  hold: 3900, // "Look straight at the camera" (not a challenge step)
  flash: 4300, // 300 ms colour flash during the hold
  flashMs: 300,
  step3: 5300,
  stop: 7400,
} as const;
