import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { IS_PROTECTED } from "../src/config";
import { Button, H1, P, Screen } from "../src/components/ui";
import { useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors } from "../src/theme";

const items = [
  "We check that you are using a genuine phone.",
  "We take photos of the front and back of your national ID.",
  "We record a short selfie video while you follow three quick prompts.",
  "An automated check confirms the selfie is you, recorded live on this phone.",
  "Your photos and video are sent to the bank and kept only as evidence for your application.",
].filter((_, i) => IS_PROTECTED || i !== 0);

export default function Consent() {
  const set = useApp((s) => s.set);
  const [branch, setBranch] = useState(false);

  if (branch) {
    return (
      <Screen>
        <H1>Verify at a branch</H1>
        <P muted>
          Bring your national ID to any Hawiya Bank branch. A member of staff will open your account. No automated
          check is used.
        </P>
        <View style={{ flex: 1 }} />
        <Button kind="ghost" title="Back to start" onPress={() => router.replace("/")} />
      </Screen>
    );
  }

  return (
    <Screen step={STEP.consent}>
      <H1>Before we start</H1>
      <P muted>An automated check helps protect your account from people pretending to be you.</P>
      <View style={st.list}>
        {items.map((t) => (
          <View key={t} style={st.row}>
            <Text style={st.tick}>✓</Text>
            <Text style={st.item}>{t}</Text>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <Button
        title="I agree, continue"
        onPress={() => {
          set({ consentAt: new Date().toISOString() });
          router.push(IS_PROTECTED ? "/device-check" : "/scan-id");
        }}
      />
      <Button kind="ghost" title="Verify at a branch instead" onPress={() => setBranch(true)} />
    </Screen>
  );
}

const st = StyleSheet.create({
  list: { gap: 12, marginTop: 6 },
  row: { flexDirection: "row", gap: 10 },
  tick: { color: colors.green, fontSize: 16, fontWeight: "800", width: 18 },
  item: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.ink },
});
