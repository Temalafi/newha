/**
 * Offline stand-in for the detection server, with the same calls and shapes.
 * Used when no API URL is baked in, or when the demo panel switches to Mock
 * (for example if the venue network fails). It runs NO real checks.
 */
import { ApiError, type Metadata, type Status, type StatusResponse, type UploadFiles } from "./types";

interface MockAttempt {
  status: Status;
  readyAt: number;
  final: Status;
}

const attempts = new Map<string, MockAttempt>();

const finalFor: Record<string, Status> = {
  genuine: "approved",
  face_swap: "flagged",
  replay_attack: "flagged",
  virtual_camera: "flagged",
  id_mismatch: "review",
  rooted_device: "flagged",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function health(): Promise<boolean> {
  return true;
}

export async function verify(_files: UploadFiles, metadata: Metadata): Promise<string> {
  await sleep(600);
  const id = `mock-${Math.random().toString(16).slice(2, 10)}`;
  const final = finalFor[metadata.demo_scenario ?? "genuine"] ?? "review";
  attempts.set(id, { status: "processing", readyAt: Date.now() + 3000, final });
  return id;
}

export async function getStatus(requestId: string): Promise<StatusResponse> {
  await sleep(150);
  const a = attempts.get(requestId);
  if (!a) throw new ApiError("http", 404, "HTTP 404");
  if (a.status === "processing" && Date.now() >= a.readyAt) a.status = a.final;
  return { status: a.status, updated_at: new Date().toISOString() };
}

export async function appeal(requestId: string, _message: string): Promise<void> {
  await sleep(300);
  if (!attempts.has(requestId)) throw new ApiError("http", 404, "HTTP 404");
}

/** Demo panel only: play the analyst's dashboard decision in mock mode. */
export function analystDecision(requestId: string, status: Status): boolean {
  const a = attempts.get(requestId);
  if (!a) return false;
  a.status = status;
  a.final = status;
  return true;
}
