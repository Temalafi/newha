import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, H1, P, Screen } from "../src/components/ui";
import { checkDevice } from "../src/sdk";
import { useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors } from "../src/theme";

const LABEL: Record<string, string> = {
  "genuine device": "Genuine device",
  "app not modified": "App not modified",
  "no emulator": "Not an emulator",
  "no virtual camera": "Real camera",
  "no hooking tools": "No tampering tools",
};

export default function DeviceCheck() {
  const scenario = useApp((s) => s.scenario);
  const report = useMemo(() => checkDevice(scenario), [scenario]);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (shown >= report.checks.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 350);
    return () => clearTimeout(t);
  }, [shown, report.checks.length]);

  const done = shown >= report.checks.length;

  useEffect(() => {
    if (!done || report.blocking) return;
    // Non-blocking problems continue; the server decides what they mean.
    const t = setTimeout(() => router.replace("/scan-id"), 600);
    return () => clearTimeout(t);
  }, [done, report.blocking]);

  if (done && report.blocking) {
    return (
      <Screen step={STEP.device}>
        <H1>We can't verify on this device</H1>
        <P muted>For your security, please try again on another phone, or visit a branch with your national ID.</P>
        <View style={{ flex: 1 }} />
        <Button title="Back to start" onPress={() => router.replace("/")} />
      </Screen>
    );
  }

  return (
    <Screen step={STEP.device}>
      <H1>Checking your phone</H1>
      <P muted>This takes a few seconds.</P>
      <View style={st.list}>
        {report.checks.slice(0, shown).map((c) => (
          <View key={c.name} style={st.row}>
            {/* The customer sees a neutral mark for a failed non-blocking check; details go to the server. */}
            <Text style={[st.mark, { color: c.passed ? colors.green : colors.amber }]}>{c.passed ? "✓" : "•"}</Text>
            <Text style={st.item}>{LABEL[c.name] ?? c.name}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  list: { gap: 14, marginTop: 10 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  mark: { fontSize: 20, fontWeight: "800", width: 22 },
  item: { fontSize: 16, color: colors.ink },
});
