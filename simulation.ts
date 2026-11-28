/**
 * VULNERABLE BUILD ONLY: an educational simulation of a bank that checks face match only.
 * It never calls the server and never opens a real account. It exists to show judges why
 * "same face as the ID" is not enough: a face-swap of the ID holder still matches.
 */
import type { Scenario } from "../api/types";

export interface SimResult {
  decision: "approved" | "rejected";
  similarity: number;
  why: string;
}

const SIMILARITY: Record<Scenario, number> = {
  genuine: 0.84,
  face_swap: 0.79,
  replay_attack: 0.82,
  virtual_camera: 0.8,
  id_mismatch: 0.18,
  rooted_device: 0.83,
};

export async function simulateFaceOnly(scenario: Scenario): Promise<SimResult> {
  await new Promise((r) => setTimeout(r, 1500));
  const similarity = SIMILARITY[scenario];
  const match = similarity >= 0.5;
  return {
    decision: match ? "approved" : "rejected",
    similarity,
    why: match
      ? scenario === "genuine"
        ? "Face matched the ID photo."
        : "Face matched the ID photo. This bank never asks whether the face is real or how the video was captured, so the attack gets an account."
      : "Face did not match the ID photo.",
  };
}
