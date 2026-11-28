import { IS_PROTECTED } from "./config";

/** Progress-dot index per screen. The simulation build has no device-check screen. */
export const STEP = IS_PROTECTED
  ? { consent: 1, device: 2, scanId: 3, selfie: 4, review: 5, result: 6 }
  : { consent: 1, device: 0, scanId: 2, selfie: 3, review: 4, result: 5 };
