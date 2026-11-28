import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { analystDecision, api, techLabel } from "../src/api";
import type { Scenario, Status } from "../src/api/types";
import { IS_PROTECTED, isAllowedUrl, VARIANT } from "../src/config";
import { Button, H1, Screen } from "../src/components/ui";
import { saveSettings, useApp, type ApiMode } from "../src/state/store";
import { colors, radius } from "../src/theme";

const scenarios: { id: Scenario; title: string; sub: string }[] = [
  { id: "genuine", title: "Genuine customer", sub: "Real person, matches the ID" },
  { id: "face_swap", title: "Face swap", sub: "Deepfake of the ID holder" },
  { id: "replay_attack", title: "Replay attack", sub: "Pre-recorded video of the ID holder" },
  { id: "virtual_camera", title: "Virtual camera", sub: "Injected camera feed (device check fails)" },
  { id: "id_mismatch", title: "Wrong person", sub: "Real face, different from the ID" },
  { id: "rooted_device", title: "Rooted phone", sub: "Blocked on the phone, nothing is sent" },
];

export default function Demo() {
  const s = useApp();
  const [url, setUrl] = useState(s.apiUrl);
  const [health, setHealth] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const urlOk = isAllowedUrl(url.trim());

  const applyUrl = async () => {
    s.set({ apiUrl: url.trim().replace(/\/+$/, "") });
    await saveSettings();
  };

  const testConnection = async () => {
    setTesting(true);
    setHealth(null);
    await applyUrl();
    try {
      setHealth((await api.health()) ? "Connected" : "Server answered, but not OK");
    } catch (e) {
      setHealth(`Not reachable (${techLabel(e)}). Check the hotspot, the IP and the Windows firewall.`);
    } finally {
      setTesting(false);
    }
  };

  const setMode = async (m: ApiMode) => {
    s.set({ apiMode: m });
    await saveSettings();
  };

  const analyst = (st: Status) => {
    if (s.requestId && analystDecision(s.requestId, st)) setHealth(`Mock analyst set ${st}`);
    else setHealth("No mock request to decide. Submit one first.");
  };

  return (
    <Screen>
      <H1>Demo panel</H1>

      <Section title="This build">
        <Text style={st.kv}>
          Variant: <Text style={st.b}>{VARIANT === "protected" ? "Protected (live server)" : "No guard (simulation)"}</Text>
        </Text>
      </Section>

      {IS_PROTECTED ? (
        <Section title="Server">
          <View style={st.modes}>
            {(["live", "mock"] as ApiMode[]).map((m) => (
              <Pressable
                key={m}
                onPress={() => void setMode(m)}
                style={[st.mode, s.apiMode === m && st.optionOn]}
                accessibilityRole="radio"
                accessibilityState={{ selected: s.apiMode === m }}
              >
                <Text style={st.optTitle}>{m === "live" ? "Live server" : "Offline mock"}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={url}
            onChangeText={setUrl}
            onEndEditing={() => void applyUrl()}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder="http://192.168.137.1:8000"
            style={[st.input, !urlOk && { borderColor: colors.red }]}
            accessibilityLabel="Server URL"
          />
          {!urlOk ? <Text style={st.warn}>Use https, or http to a private address (192.168.*, 10.*, 172.16–31.*).</Text> : null}
          <Button title="Test connection" kind="secondary" loading={testing} onPress={() => void testConnection()} />
          {health ? <Text style={st.kv}>{health}</Text> : null}
          <Text style={st.note}>
            Hotspot: 192.168.137.1 · Emulator: 10.0.2.2 · Venue Wi-Fi: the laptop's ipconfig address
          </Text>
        </Section>
      ) : null}

      <Section
        title={
          IS_PROTECTED
            ? "Scenario (sent as demo_scenario; decides scores only in server mock mode)"
            : "Scenario (drives the simulation)"
        }
      >
        {scenarios.map((sc) => (
          <Pressable
            key={sc.id}
            onPress={() => s.set({ scenario: sc.id })}
            style={[st.option, s.scenario === sc.id && st.optionOn]}
            accessibilityRole="radio"
            accessibilityState={{ selected: s.scenario === sc.id }}
          >
            <Text style={st.optTitle}>{sc.title}</Text>
            <Text style={st.optSub}>{sc.sub}</Text>
          </Pressable>
        ))}
      </Section>

      {IS_PROTECTED ? (
        <Section title="Institution and flow">
          <View style={st.modes}>
            {(["bank", "wallet"] as const).map((i) => (
              <Pressable key={i} onPress={() => s.set({ institution: i })} style={[st.mode, s.institution === i && st.optionOn]}>
                <Text style={st.optTitle}>{i === "bank" ? "Bank (hawiya-guard)" : "Wallet (sahl-wallet)"}</Text>
              </Pressable>
            ))}
          </View>
          <View style={st.modes}>
            {(["new_account", "login"] as const).map((f) => (
              <Pressable key={f} onPress={() => s.set({ flow: f })} style={[st.mode, s.flow === f && st.optionOn]}>
                <Text style={st.optTitle}>{f === "new_account" ? "New account" : "Login"}</Text>
              </Pressable>
            ))}
          </View>
        </Section>
      ) : null}

      {IS_PROTECTED && s.apiMode === "mock" ? (
        <Section title="Mock analyst (offline only; live decisions come from the dashboard)">
          <View style={st.modes}>
            <Button kind="ghost" title="Request selfie" onPress={() => analyst("retry_selfie")} style={{ flex: 1 }} />
            <Button kind="ghost" title="Approve" onPress={() => analyst("approved")} style={{ flex: 1 }} />
            <Button kind="ghost" title="Reject" onPress={() => analyst("rejected")} style={{ flex: 1 }} />
          </View>
        </Section>
      ) : null}

      <Section title="Options">
        <Toggle label="Show the demo view on the result screen" value={s.judgeView} onChange={(v) => s.set({ judgeView: v })} />
        <Toggle
          label="Allow picking ID photos / selfie video from the gallery (attack demo)"
          value={s.allowGallery}
          onChange={(v) => s.set({ allowGallery: v })}
        />
      </Section>

      <Button title="Done" kind="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.section}>{title}</Text>
      {children}
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={st.toggle}>
      <Text style={st.toggleLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.red }} />
    </View>
  );
}

const st = StyleSheet.create({
  section: { fontSize: 12, fontWeight: "800", color: colors.muted, letterSpacing: 0.8, textTransform: "uppercase" },
  kv: { fontSize: 14, color: colors.ink },
  b: { fontWeight: "700" },
  note: { fontSize: 12, color: colors.muted },
  warn: { fontSize: 12, color: colors.red },
  modes: { flexDirection: "row", gap: 8 },
  mode: { flex: 1, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius, padding: 12, minHeight: 48, justifyContent: "center" },
  option: { borderWidth: 1.5, borderColor: colors.line, borderRadius: radius, padding: 12, minHeight: 52 },
  optionOn: { borderColor: colors.red, backgroundColor: "#FDF0F2" },
  optTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  optSub: { fontSize: 13, color: colors.muted },
  input: {
    minHeight: 48,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.ink,
  },
  toggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 },
  toggleLabel: { flex: 1, fontSize: 14, color: colors.ink },
});
