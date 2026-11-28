import type { ExpoConfig } from "expo/config";

/**
 * Two builds from one codebase.
 *   APP_VARIANT=vulnerable -> calls ONLY the face verification API
 *   APP_VARIANT=protected  -> calls face verification AND deepfake detection
 * Each build gets its own name and Android package, so both APKs
 * can sit side by side on the same demo phone.
 */
const variant = process.env.APP_VARIANT === "protected" ? "protected" : "vulnerable";
const isProtected = variant === "protected";

const config: ExpoConfig = {
  name: isProtected ? "Hawiya Guard (Protected)" : "Hawiya Bank (No Guard)",
  slug: "hawiya-guard-app",
  scheme: "hawiyaguard",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  ios: {
    supportsTablet: false,
    bundleIdentifier: isProtected ? "com.hawiyaguard.protected" : "com.hawiyaguard.vulnerable",
  },
  android: {
    package: isProtected ? "com.hawiyaguard.protected" : "com.hawiyaguard.vulnerable",
    adaptiveIcon: {
      backgroundColor: isProtected ? "#1B2A4A" : "#6B7280",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    // RECORD_AUDIO: expo-camera asks for it when recording video even though the clip is muted.
    permissions: ["android.permission.CAMERA", "android.permission.RECORD_AUDIO", "android.permission.INTERNET"],
  },
  plugins: [
    "expo-router",
    [
      "expo-camera",
      {
        cameraPermission: "We use the camera to scan your ID and record a short selfie video.",
        microphonePermission: "The camera needs this to record video. Your selfie is recorded without sound.",
        recordAudioAndroid: true,
      },
    ],
    ["expo-sensors", { motionPermission: "We read your phone's motion during the selfie to confirm it is recorded live." }],
    "expo-secure-store",
    [
      "expo-image-picker",
      { photosPermission: "Demo mode lets you pick a prepared ID photo or selfie video." },
    ],
    // The APIs run on a laptop over plain http on the venue Wi-Fi.
    ["expo-build-properties", { android: { usesCleartextTraffic: true } }],
  ],
  extra: {
    variant,
  },
};

export default config;
