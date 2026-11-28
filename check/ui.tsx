import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { IS_PROTECTED } from "../config";
import { colors, radius } from "../theme";

export function VariantBadge() {
  return (
    <View style={[s.badge, { backgroundColor: IS_PROTECTED ? colors.blue : colors.grey }]}>
      <Text style={s.badgeText}>{IS_PROTECTED ? "🛡  PROTECTED" : "⚠  NO GUARD · SIMULATION"}</Text>
    </View>
  );
}

export function Screen({
  children,
  step,
  scroll = true,
}: {
  children: React.ReactNode;
  step?: number; // 1..TOTAL_STEPS
  scroll?: boolean;
}) {
  const body = <View style={s.body}>{children}</View>;
  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      <View style={s.header}>
        <Text style={s.logo}>Hawiya</Text>
        <VariantBadge />
      </View>
      {step ? <Progress step={step} /> : null}
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

/** Protected flow: consent, device, ID, selfie, review, result. The simulation skips the device check. */
export const TOTAL_STEPS = IS_PROTECTED ? 6 : 5;

function Progress({ step }: { step: number }) {
  const all = Array.from({ length: TOTAL_STEPS }, (_, i) => i + 1);
  return (
    <View style={s.dots} accessibilityLabel={`Step ${step} of ${TOTAL_STEPS}`}>
      {all.map((i) => (
        <View key={i} style={[s.dot, i <= step && { backgroundColor: colors.red }]} />
      ))}
    </View>
  );
}

export function Button({
  title,
  onPress,
  kind = "primary",
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === "primary" ? colors.red : kind === "secondary" ? colors.blue : "transparent";
  const fg = kind === "ghost" ? colors.blue : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 },
        kind === "ghost" && { borderWidth: 1.5, borderColor: colors.line },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export const H1 = ({ children, center }: { children: React.ReactNode; center?: boolean }) => (
  <Text style={[s.h1, center && { textAlign: "center" }]}>{children}</Text>
);
export const P = ({ children, muted, center }: { children: React.ReactNode; muted?: boolean; center?: boolean }) => (
  <Text style={[s.p, muted && { color: colors.muted }, center && { textAlign: "center" }]}>{children}</Text>
);

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  logo: { fontSize: 22, fontWeight: "800", color: colors.brand, letterSpacing: -0.5 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "800", letterSpacing: 0.5 },
  dots: { flexDirection: "row", gap: 6, paddingHorizontal: 20, marginBottom: 6 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.line },
  body: { flex: 1, padding: 20, gap: 14 },
  btn: { minHeight: 52, borderRadius: radius, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  btnText: { fontSize: 16, fontWeight: "700" },
  h1: { fontSize: 26, fontWeight: "800", color: colors.ink, letterSpacing: -0.4 },
  p: { fontSize: 16, lineHeight: 23, color: colors.ink },
});
