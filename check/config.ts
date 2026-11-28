import Constants from "expo-constants";

export type Variant = "vulnerable" | "protected";

const fromConfig = (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant;

/**
 * Which build this is. app.config.ts writes it into `extra.variant` from APP_VARIANT,
 * so the APK name, package and behaviour always agree.
 */
export const VARIANT: Variant = fromConfig === "protected" ? "protected" : "vulnerable";
export const IS_PROTECTED = VARIANT === "protected";

const clean = (u?: string) => (u ?? "").trim().replace(/\/+$/, "");

/**
 * Detection server base URL, baked in at build time (eas.json -> EXPO_PUBLIC_API_URL).
 * Empty = the app starts in offline mock mode. The demo panel can also switch to mock at runtime.
 */
export const API_URL = clean(process.env.EXPO_PUBLIC_API_URL);

/**
 * Optional HMAC key agreed with the server owner (hex). If empty, the app creates a
 * random demo key once and keeps it in SecureStore. The server today only checks that
 * the signature is 64 hex characters.
 */
export const DEMO_SIGNING_KEY_HEX = (process.env.EXPO_PUBLIC_DEMO_SIGNING_KEY ?? "").trim();

/** Plain http is allowed only to private network addresses (laptop on the hotspot or venue Wi-Fi). */
export function isAllowedUrl(url: string): boolean {
  const m = /^(https?):\/\/([^/:]+)/i.exec(url);
  if (!m) return false;
  if (m[1].toLowerCase() === "https") return true;
  const host = m[2];
  if (/^10\./.test(host) || /^192\.168\./.test(host)) return true;
  const b = /^172\.(\d+)\./.exec(host);
  return !!b && Number(b[1]) >= 16 && Number(b[1]) <= 31;
}

export const POLL_INTERVAL_MS = 2000;
export const POLL_WINDOW_MS = 60_000;
export const REQUEST_TIMEOUT_MS = 30_000;

/** Server limits (see SERVER_CONTRACT in the README). */
export const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export const INSTITUTIONS = {
  bank: "hawiya-guard",
  wallet: "sahl-wallet",
} as const;
