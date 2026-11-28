# Hawiya Guard e-KYC app (Expo, Android APK)

Phone client for the **full deepfake and camera-injection flow** of the Hawiya Guard server
(`server/`, port 8000): `POST /verify` → `GET /status/{id}` → `POST /appeal`.
It is separate from `mobile/` (the Flutter face-login app), as agreed by the team.

The app collects evidence. **The server decides.** The app never decides approval and never shows
scores, reasons, "deepfake" or "fraud" to the customer.

## Two builds from one codebase

| Build | Package | What it does |
|---|---|---|
| **protected** (blue) | `com.hawiyaguard.protected` | Real client of the Hawiya Guard server: device check, ID front + back, 3-step challenge video with motion, SHA-256 + HMAC, `/verify`, status polling, retry selfie, appeal |
| **vulnerable** (grey) | `com.hawiyaguard.vulnerable` | **Labelled simulation** of a bank that only compares the face with the ID. Never calls the server and never opens a real account. Used to show why face match alone lets a face-swap through |

## Flow (protected)

Welcome → Consent → Device check → Scan ID (front, back, 10-digit number) → Live selfie → Review → Result → (Appeal / Retry selfie) → Account

Selfie timeline (ms after recording starts, `src/sdk/challenge.ts`):
step 1 at 1000, step 2 at 2500, "look straight" hold 3900–5300 (colour flash at 4300),
step 3 at 5300, stop at 7400. The hold puts a frontal face at ~57% of the clip, which is the frame
the server uses for face match. Steps are always `blink`, `turn_left`, `turn_right` in random order
(the server measures phone motion during the `turn` steps).

Step times and motion samples share one clock: milliseconds since the video really started,
estimated from the first `onRecordingProgress` event.

## What is real and what is simulated (tell the judges)

| Part | Status |
|---|---|
| Challenge id per recording, step timestamps, 20 Hz motion in degrees | Real |
| SHA-256 of the exact uploaded bytes, JPEG/MP4 checks, size limits | Real |
| HMAC-SHA256 capture signature | Real HMAC, **demo key** in SecureStore (production: Android Keystore). Server checks the format only |
| "No emulator" device check | Real (`expo-device`) |
| Root, Frida, virtual camera, Play Integrity | **Simulated** by the demo scenario (needs native code) |
| Model scores in server `mock` mode | Decided by `demo_scenario`; the server's injection checks still run on the real data |

## Run in development

```bash
npm install
cp .env.example .env
npm run start:protected      # or start:vulnerable
```

## Build the APKs

```bash
npm i -g eas-cli
eas login
eas build -p android --profile protected
eas build -p android --profile vulnerable
```

The default server URL is `http://192.168.137.1:8000` (Windows Mobile Hotspot). It can be changed
in the app without a rebuild: long-press the logo for 1.5 s → **Server** → edit the URL →
**Test connection** (`GET /health`). Use `10.0.2.2:8000` on the Android emulator.
Plain http is allowed only to private addresses (`10.*`, `172.16–31.*`, `192.168.*`).

## Demo panel (long-press the logo)

- **Server:** Live / Offline mock, URL, Test connection. Offline mock answers like the server, so the demo still runs if the network fails.
- **Scenario:** `genuine`, `face_swap`, `replay_attack`, `virtual_camera`, `id_mismatch`, `rooted_device` (sent as `demo_scenario`).
- **Institution / flow:** bank = `hawiya-guard`, wallet = `sahl-wallet`; `new_account` or `login`.
- **Mock analyst** (offline mock only): request selfie, approve, reject. With the live server, use the dashboard.
- **Demo view:** request id and last status code on the result screen (no scores: the server never sends them).
- **Gallery:** pick a prepared video instead of the camera. It has no live motion, so the server should flag it (camera-injection demo).

## Expected results against the server

| Scenario | Phone shows |
|---|---|
| genuine | Your account is ready |
| face_swap, replay_attack, virtual_camera, id_mismatch | Your request is under review |
| rooted_device | Blocked on the phone, nothing sent |
| Analyst presses "Request New Selfie" | Please record a new selfie → new challenge, same ID photos |

If a genuine run is not approved, read the reasons on the dashboard (`GET /attempts/{id}`):
`MOTION_MISMATCH` (hold the phone in the hand and turn with it), `CHALLENGE_TIMING`,
`HASH_MISMATCH` or `MEDIA_TAMPERED`.

## Layout

```
app/              screens: index consent device-check scan-id selfie review result appeal home demo
src/api/          client.ts (live), mock.ts (offline), index.ts (switch + customer messages), types.ts
src/sdk/          challenge, motion, integrity (hash, HMAC, file checks), device, simulation, index (submit)
src/state/        zustand store + SecureStore persistence (session survives an app restart)
```

## Never commit

`.env`, `*.apk`, videos, `node_modules/`, `android/`, `ios/`.
