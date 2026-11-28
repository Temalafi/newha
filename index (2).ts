/** Picks the live client or the offline mock, per the current API mode in the store. */
import { useApp } from "../state/store";
import * as live from "./client";
import * as mock from "./mock";
import { ApiError } from "./types";

const pick = () => (useApp.getState().apiMode === "live" ? live : mock);

export const api = {
  health: () => pick().health(),
  verify: (...a: Parameters<typeof live.verify>) => pick().verify(...a),
  getStatus: (id: string) => pick().getStatus(id),
  appeal: (id: string, message: string) => pick().appeal(id, message),
};

export { analystDecision } from "./mock";

/** Calm customer wording for any API failure. Never shows the server's `detail`. */
export function customerMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.kind === "network" || e.kind === "timeout" || e.kind === "blocked_url")
      return "We couldn't reach our service. Check your connection and try again.";
    if (e.httpStatus === 413) return "Your photos or video are too large. Please record them again.";
    if (e.httpStatus === 429) return "Too many attempts. Please wait a minute and try again.";
    if (e.httpStatus === 404) return "We couldn't find your application. Please start again.";
  }
  return "Something went wrong on our side. Please try again in a moment.";
}

/** Short technical label for the judge view / dev logs. Contains no customer data. */
export function techLabel(e: unknown): string {
  if (e instanceof ApiError) return e.httpStatus ? `HTTP ${e.httpStatus}` : e.kind;
  return e instanceof Error ? e.name : "error";
}
