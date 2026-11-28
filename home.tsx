import { Redirect, router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { IS_PROTECTED } from "../src/config";
import { Button, H1, P, Screen } from "../src/components/ui";
import { maskId, useApp } from "../src/state/store";
import { colors, radius } from "../src/theme";

/** Demo account screen. Opens only after an approval (from the server, or from the simulation). */
export default function Home() {
  const { nationalId, status, sim } = useApp();
  const approved = IS_PROTECTED ? status === "approved" : sim?.decision === "approved";
  if (!approved) return <Redirect href="/" />;

  return (
    <Screen>
      <H1>My account</H1>
      <P muted>National ID {maskId(nationalId)}</P>
      <View style={st.card}>
        <Text style={st.label}>Current account</Text>
        <Text style={st.balance}>0.000 JOD</Text>
        <Text style={st.iban}>JO** HAWI 0000 0000 0000 0000 0000 00</Text>
      </View>
      {!IS_PROTECTED ? (
        <P muted>Simulation only. No real account was opened.</P>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button kind="ghost" title="Back to start" onPress={() => router.replace("/")} />
    </Screen>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.brand, borderRadius: radius, padding: 20, gap: 6 },
  label: { color: "#C9D1E0", fontSize: 13, fontWeight: "700" },
  balance: { color: "#fff", fontSize: 34, fontWeight: "800" },
  iban: { color: "#C9D1E0", fontSize: 12, letterSpacing: 1 },
});
