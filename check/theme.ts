import { IS_PROTECTED } from "./config";

export const colors = {
  red: "#D7263D",
  blue: "#1B2A4A",
  green: "#1F7A4D",
  amber: "#9A6200",
  ink: "#141821",
  muted: "#5B6475",
  line: "#E3E6EC",
  bg: "#FFFFFF",
  soft: "#F4F6F9",
  grey: "#6B7280",
  /** The vulnerable build is grey, the protected build is brand blue. */
  brand: IS_PROTECTED ? "#1B2A4A" : "#6B7280",
};

export const radius = 14;
