/**
 * Capture integrity: exact-byte hashes, file-type checks and the HMAC capture signature.
 * Order in the submit flow: validate -> hash -> sign -> upload the SAME files. Never touch a file after hashing.
 */
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { DEMO_SIGNING_KEY_HEX, MAX_PHOTO_BYTES, MAX_VIDEO_BYTES } from "../config";

const KEY_NAME = "hawiya.demo_signing_key";

/** Lowercase hex SHA-256 of the file's exact bytes, computed natively (no base64 round trip). */
export async function sha256File(uri: string): Promise<string> {
  return (await new File(uri).digest("SHA-256")).toLowerCase();
}

function headBytes(uri: string, n: number): Uint8Array {
  const handle = new File(uri).open();
  try {
    return handle.readBytesSync(n);
  } finally {
    handle.close();
  }
}

export type FileProblem = "missing" | "too_large" | "not_jpeg" | "not_video";

/** Same rules the server applies: JPEG magic bytes FF D8 FF, max 6 MB. */
export function checkJpeg(uri: string): FileProblem | null {
  const f = new File(uri);
  if (!f.exists || f.size === 0) return "missing";
  if (f.size > MAX_PHOTO_BYTES) return "too_large";
  const b = headBytes(uri, 3);
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? null : "not_jpeg";
}

/** Same rules the server applies: bytes 4..8 are ftyp/moov/mdat/wide/free, max 25 MB. */
export function checkVideo(uri: string): { problem: FileProblem | null; mime: string } {
  const f = new File(uri);
  if (!f.exists || f.size === 0) return { problem: "missing", mime: "video/mp4" };
  if (f.size > MAX_VIDEO_BYTES) return { problem: "too_large", mime: "video/mp4" };
  const b = headBytes(uri, 12);
  const brand = String.fromCharCode(b[4], b[5], b[6], b[7]);
  if (!["ftyp", "moov", "mdat", "wide", "free"].includes(brand)) return { problem: "not_video", mime: "video/mp4" };
  const isMov = b[8] === 0x71 && b[9] === 0x74; // "qt"
  return { problem: null, mime: isMov ? "video/quicktime" : "video/mp4" };
}

async function signingKey(): Promise<Uint8Array> {
  if (/^[0-9a-fA-F]{64}$/.test(DEMO_SIGNING_KEY_HEX)) return hexToBytes(DEMO_SIGNING_KEY_HEX);
  let hex = await SecureStore.getItemAsync(KEY_NAME);
  if (!hex || !/^[0-9a-f]{64}$/.test(hex)) {
    hex = bytesToHex(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync(KEY_NAME, hex);
  }
  return hexToBytes(hex);
}

/**
 * HMAC-SHA256 (hex) over "id_front|id_back|selfie_video|challenge_id".
 * Demo key in SecureStore; production would use a hardware-backed key (Android Keystore) and
 * the server would verify it. Today the server only checks the format (64 hex characters).
 */
export async function signCapture(
  hashes: { id_front: string; id_back: string; selfie_video: string },
  challengeId: string,
): Promise<string> {
  const msg = `${hashes.id_front}|${hashes.id_back}|${hashes.selfie_video}|${challengeId}`;
  return bytesToHex(hmac(sha256, await signingKey(), utf8ToBytes(msg)));
}

/** Best effort delete of a local media file. */
export function deleteFile(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
}
