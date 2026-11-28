import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { IS_PROTECTED } from "../src/config";
import { Button, P, Screen } from "../src/components/ui";
import { resetApplication, useApp } from "../src/state/store";
import { colors } from "../src/theme";

export default function Welcome() {
  const requestId = useApp((s) => s.requestId);

  return (
    <Screen>
      <View style={st.hero}>
        <Pressable
          onLongPress={() => router.push("/demo")}
          delayLongPress={1500}
          accessibilityHint="Long press to open the demo panel"
        >
          <View style={[st.mark, { backgroundColor: colors.brand }]}>
            <Text style={st.markText}>{IS_PROTECTED ? "🛡" : "H"}</Text>
          </View>
        </Pressable>
        <Text style={st.title}>Hawiya Bank</Text>
        <P muted center>
          Open a bank account in two minutes with your national ID and a short selfie.
        </P>
        {IS_PROTECTED ? (
          <View style={[st.note, { borderColor: colors.blue }]}>
            <Text style={st.noteText}>Your identity check is protected by Hawiya Guard.</Text>
          </View>
        ) : (
          <View style={[st.note, { borderColor: colors.grey }]}>
            <Text style={st.noteText}>Simulation: a bank that only compares your face with your ID photo.</Text>
          </View>
        )}
      </View>
      <View style={{ gap: 10 }}>
        {requestId && IS_PROTECTED ? (
          <Button title="Continue my application" kind="secondary" onPress={() => router.push("/result")} />
        ) : null}
        <Button
          title="Open an account"
          onPress={async () => {
            await resetApplication();
            router.push("/consent");
          }}
        />
        <Text style={st.hint}>Long-press the logo for the demo panel</Text>
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  mark: { width: 96, height: 96, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  markText: { color: "#fff", fontSize: 44, fontWeight: "800" },
  title: { fontSize: 32, fontWeight: "800", color: colors.ink },
  note: { borderWidth: 1.5, borderRadius: 12, padding: 12, marginTop: 6 },
  noteText: { color: colors.ink, fontSize: 14, textAlign: "center", fontWeight: "600" },
  hint: { textAlign: "center", color: colors.muted, fontSize: 12 },
});
