/**
 * Live client for the Hawiya Guard detection server.
 *   POST /verify   multipart: id_front, id_back, selfie_video, metadata -> 202 {request_id, status}
 *   GET  /status/{id}                                            -> {status, updated_at}
 *   POST /appeal   {request_id, message}                         -> {ok: true}
 *   GET  /health                                                 -> {ok: true, ...}
 */
import { isAllowedUrl, REQUEST_TIMEOUT_MS } from "../config";
import { useApp } from "../state/store";
import { ApiError, type Metadata, type Status, type StatusResponse, type UploadFiles } from "./types";

const STATUSES: Status[] = ["processing", "approved", "review", "flagged", "retry_selfie", "rejected"];

/** The server URL is editable in the demo panel (team rule: never require a rebuild for a new IP). */
const baseUrl = () => useApp.getState().apiUrl.trim().replace(/\/+$/, "");

async function request(path: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<unknown> {
  const url = baseUrl() + path;
  if (!isAllowedUrl(url)) throw new ApiError("blocked_url", null, "URL not allowed");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new ApiError("timeout", null, "timeout");
    throw new ApiError("network", null, "network");
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  if (!res.ok) {
    // `detail` is never shown to the customer and never logged (it may echo submitted values).
    throw new ApiError("http", res.status, `HTTP ${res.status}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError("bad_response", res.status, "not json");
  }
}

export async function health(): Promise<boolean> {
  const r = (await request("/health", { method: "GET" }, 5000)) as { ok?: unknown };
  return r?.ok === true;
}

export async function verify(files: UploadFiles, metadata: Metadata): Promise<string> {
  const ext = files.videoMime.includes("quicktime") ? "mov" : "mp4";
  const form = new FormData();
  // React Native accepts {uri, name, type} objects. Do NOT set Content-Type: fetch adds the boundary.
  form.append("id_front", { uri: files.idFrontUri, name: "id_front.jpg", type: "image/jpeg" } as unknown as Blob);
  form.append("id_back", { uri: files.idBackUri, name: "id_back.jpg", type: "image/jpeg" } as unknown as Blob);
  form.append("selfie_video", { uri: files.videoUri, name: `selfie.${ext}`, type: files.videoMime } as unknown as Blob);
  form.append("metadata", JSON.stringify(metadata));

  const r = (await request("/verify", { method: "POST", body: form, headers: { Accept: "application/json" } }, 60_000)) as {
    request_id?: unknown;
  };
  if (typeof r?.request_id !== "string" || !r.request_id) throw new ApiError("bad_response", 202, "no request_id");
  return r.request_id;
}

export async function getStatus(requestId: string): Promise<StatusResponse> {
  const r = (await request(`/status/${encodeURIComponent(requestId)}`, { method: "GET" }, 10_000)) as {
    status?: unknown;
    updated_at?: unknown;
  };
  if (typeof r?.status !== "string" || !STATUSES.includes(r.status as Status)) {
    throw new ApiError("bad_response", 200, "unknown status");
  }
  return { status: r.status as Status, updated_at: typeof r.updated_at === "string" ? r.updated_at : undefined };
}

export async function appeal(requestId: string, message: string): Promise<void> {
  await request("/appeal", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ request_id: requestId, message }),
  });
}
