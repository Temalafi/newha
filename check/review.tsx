import { router, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { customerMessage } from "../src/api";
import { IS_PROTECTED } from "../src/config";
import { Button, H1, P, Screen } from "../src/components/ui";
import { simulateFaceOnly, SubmitError, submitVerification } from "../src/sdk";
import { maskId, useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors, radius } from "../src/theme";

export default function Review() {
  const s = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needSelfie, setNeedSelfie] = useState(false);
  const [go, setGo] = useState(false);
  const sending = useRef(false); // no double submit

  // While uploading, Back and swipe-back are blocked so files can't be deleted mid-upload.
  usePreventRemove(busy, () => {});

  const complete = !!(s.idFrontUri && s.idBackUri && s.selfie && /^\d{10}$/.test(s.nationalId));

  const submit = async () => {
    if (sending.current || !complete) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    setNeedSelfie(false);
    let ok = false;
    try {
      if (IS_PROTECTED) {
        await submitVerification();
      } else {
        useApp.getState().set({ sim: await simulateFaceOnly(s.scenario) });
      }
      ok = true;
    } catch (e) {
      if (e instanceof SubmitError) {
        if (e.reason === "abandoned") return;
        if (e.reason === "device_blocked") return router.replace("/device-check");
        if (e.reason === "new_selfie_needed") {
          setNeedSelfie(true);
          setError("We need a fresh selfie video. Your ID photos are kept.");
          return;
        }
        setError(
          e.reason === "too_large"
            ? "Your photos or video are too large. Please record them again."
            : "Something is missing or couldn't be read. Please go back and capture it again.",
        );
      } else {
        setError(customerMessage(e));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
    if (ok) setGo(true);
  };

  // Navigate only after the "busy" lock has rendered off, otherwise usePreventRemove blocks it.
  useEffect(() => {
    if (!go || busy) return;
    // Remove the capture screens from the stack: Back must not lead into a finished recording.
    if (router.canDismiss()) router.dismissAll();
    router.replace("/result");
  }, [go, busy]);

  return (
    <Screen step={STEP.review}>
      <H1>Check and send</H1>
      <P muted>National ID {maskId(s.nationalId)}</P>
      <View style={st.row}>
        <Thumb uri={s.idFrontUri} label="ID front" wide />
        <Thumb uri={s.idBackUri} label="ID back" wide />
      </View>
      <View style={st.row}>
        <Thumb uri={s.selfie?.frameUri ?? null} label="Selfie" />
      </View>
      {!complete ? <Text style={st.err}>Something is missing. Please go back and capture it.</Text> : null}
      {error ? <Text style={st.err}>{error}</Text> : null}
      <View style={{ flex: 1 }} />
      {busy ? (
        <View style={st.sending}>
          <Text style={st.sendingTitle}>Securing and sending your photos…</Text>
        </View>
      ) : null}
      {needSelfie ? (
        <Button title="Record a new selfie" onPress={() => router.back()} />
      ) : (
        <Button title="Submit" onPress={() => void submit()} loading={busy} disabled={!complete} />
      )}
    </Screen>
  );
}

function Thumb({ uri, label, wide }: { uri: string | null; label: string; wide?: boolean }) {
  return (
    <View style={{ flex: 1, gap: 6, maxWidth: wide ? undefined : 140 }}>
      <View style={[st.thumb, { aspectRatio: wide ? 1.586 : 0.75 }]}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      </View>
      <Text style={st.label}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  thumb: { borderRadius: radius, overflow: "hidden", backgroundColor: colors.soft },
  label: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  sending: { backgroundColor: colors.soft, borderRadius: radius, padding: 14, gap: 4 },
  sendingTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  err: { color: colors.red, fontSize: 14 },
});
