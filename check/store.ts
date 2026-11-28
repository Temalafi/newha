import { Directory, File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import type { MotionSample, Scenario, Status } from "../api/types";
import { API_URL } from "../config";
import type { Challenge } from "../sdk/challenge";
import type { SimResult } from "../sdk/simulation";

export type ApiMode = "live" | "mock";
export type InstitutionType = "bank" | "wallet";

export interface SelfieCapture {
  videoUri: string;
  videoMime: string;
  frameUri: string | null; // preview only, never uploaded
  challenge: Challenge;
  stepTimestamps: number[]; // ms since the estimated video start
  motion: MotionSample[];
  durationMs: number | null;
  fromGallery: boolean;
}

interface AppState {
  // settings (persisted)
  apiMode: ApiMode;
  apiUrl: string;
  // demo panel
  scenario: Scenario;
  institution: InstitutionType;
  flow: "new_account" | "login";
  judgeView: boolean;
  allowGallery: boolean;
  // capture
  consentAt: string | null;
  nationalId: string;
  idFrontUri: string | null;
  idBackUri: string | null;
  selfie: SelfieCapture | null;
  // server session (persisted)
  requestId: string | null;
  status: Status | null;
  retryOf: string | null; // set when the analyst asked for a new selfie
  // vulnerable build only
  sim: SimResult | null;
  /** Bumped on every new application, so a late upload from an abandoned one can't touch it. */
  appGen: number;

  set: (p: Partial<AppState>) => void;
}

export const useApp = create<AppState>((set) => ({
  apiMode: API_URL ? "live" : "mock",
  apiUrl: API_URL || "http://192.168.137.1:8000",
  scenario: "genuine",
  institution: "bank",
  flow: "new_account",
  judgeView: false,
  allowGallery: false,
  consentAt: null,
  nationalId: "",
  idFrontUri: null,
  idBackUri: null,
  selfie: null,
  requestId: null,
  status: null,
  retryOf: null,
  sim: null,
  appGen: 0,
  set: (p) => set(p),
}));

export const maskId = (id: string) => (id.length >= 4 ? "******" + id.slice(-4) : id);

// ---------- persistence ----------

const SETTINGS_KEY = "hawiya.settings";
const SESSION_KEY = "hawiya.session";

interface SavedSession {
  requestId: string;
  nationalId: string;
  idFrontUri: string;
  idBackUri: string;
  institution: InstitutionType;
  flow: "new_account" | "login";
  savedAt: number;
}

export async function loadPersisted(): Promise<void> {
  try {
    const s = await SecureStore.getItemAsync(SETTINGS_KEY);
    if (s) {
      const v = JSON.parse(s) as { apiMode?: ApiMode; apiUrl?: string };
      useApp.getState().set({
        ...(v.apiMode === "live" || v.apiMode === "mock" ? { apiMode: v.apiMode } : {}),
        ...(typeof v.apiUrl === "string" && v.apiUrl ? { apiUrl: v.apiUrl } : {}),
      });
    }
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    if (raw) {
      const v = JSON.parse(raw) as SavedSession;
      const fresh = Date.now() - v.savedAt < 24 * 3600 * 1000;
      if (fresh && new File(v.idFrontUri).exists && new File(v.idBackUri).exists) {
        useApp.getState().set({
          requestId: v.requestId,
          nationalId: v.nationalId,
          idFrontUri: v.idFrontUri,
          idBackUri: v.idBackUri,
          institution: v.institution,
          flow: v.flow,
          status: "processing",
        });
      } else {
        await clearSession();
      }
    }
  } catch {
    // a broken store must never block the app
  }
}

export async function saveSettings(): Promise<void> {
  const { apiMode, apiUrl } = useApp.getState();
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify({ apiMode, apiUrl })).catch(() => {});
}

export async function saveSession(): Promise<void> {
  const s = useApp.getState();
  if (!s.requestId || !s.idFrontUri || !s.idBackUri) return;
  const v: SavedSession = {
    requestId: s.requestId,
    nationalId: s.nationalId,
    idFrontUri: s.idFrontUri,
    idBackUri: s.idBackUri,
    institution: s.institution,
    flow: s.flow,
    savedAt: Date.now(),
  };
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(v)).catch(() => {});
}

/**
 * Final decision reached: delete the kept ID photos and the saved session.
 * The request id stays in memory so the customer can still send an appeal.
 */
export async function releasePhotos(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
  try {
    const dir = new Directory(Paths.document, "hawiya");
    if (dir.exists) dir.delete();
  } catch {
    // ignore
  }
  useApp.getState().set({ idFrontUri: null, idBackUri: null });
}

/** Forget the server request completely and delete the kept ID photos. */
export async function clearSession(): Promise<void> {
  await releasePhotos();
  useApp.getState().set({ requestId: null, status: null, retryOf: null });
}

/**
 * Copy an ID photo out of the camera cache into app storage, so it survives until the
 * final decision (needed to resend it when the analyst asks for a new selfie).
 */
export function keepIdPhoto(uri: string, side: "front" | "back"): string {
  const dir = new Directory(Paths.document, "hawiya");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `id_${side}_${Date.now()}.jpg`);
  new File(uri).copy(dest);
  return dest.uri;
}

/** Start a brand new application (keeps settings and demo choices). */
export async function resetApplication(): Promise<void> {
  await clearSession();
  useApp.getState().set({
    appGen: useApp.getState().appGen + 1,
    consentAt: null,
    nationalId: "",
    idFrontUri: null,
    idBackUri: null,
    selfie: null,
    sim: null,
  });
}
