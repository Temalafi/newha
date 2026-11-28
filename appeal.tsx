import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { api, customerMessage } from "../src/api";
import { ApiError } from "../src/api/types";
import { Button, H1, P, Screen } from "../src/components/ui";
import { clearSession, resetApplication, useApp } from "../src/state/store";
import { colors, radius } from "../src/theme";

export default function Appeal() {
  const requestId = useApp((s) => s.requestId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const msg = text.trim();

  if (gone) {
    return (
      <Screen>
        <H1>We couldn't find your application</H1>
        <P muted>Please start a new application.</P>
        <View style={{ flex: 1 }} />
        <Button
          title="Start again"
          onPress={async () => {
            await resetApplication();
            if (router.canDismiss()) router.dismissAll();
            router.replace("/");
          }}
        />
      </Screen>
    );
  }

  if (sent) {
    return (
      <Screen>
        <H1>Appeal sent</H1>
        <P muted>Thank you. A member of our team will review your request and contact you.</P>
        <View style={{ flex: 1 }} />
        <Button title="Back" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Send an appeal</H1>
      <P muted>Tell us anything that helps us review your request.</P>
      <TextInput
        value={text}
        onChangeText={(t) => setText(t.slice(0, 500))}
        multiline
        maxLength={500}
        placeholder="Your message"
        style={st.input}
        accessibilityLabel="Appeal message"
      />
      <Text style={st.count}>{msg.length} / 500</Text>
      {error ? <Text style={st.err}>{error}</Text> : null}
      <View style={{ flex: 1 }} />
      <Button
        title="Send appeal"
        loading={busy}
        disabled={!requestId || msg.length < 1}
        onPress={async () => {
          if (!requestId) return;
          setBusy(true);
          setError(null);
          try {
            await api.appeal(requestId, msg);
            setSent(true);
          } catch (e) {
            if (e instanceof ApiError && e.httpStatus === 404) {
              // The server no longer knows this application: forget it and offer a fresh start.
              await clearSession();
              setGone(true);
            }
            setError(customerMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button kind="ghost" title="Cancel" onPress={() => router.back()} />
    </Screen>
  );
}

const st = StyleSheet.create({
  input: {
    minHeight: 140,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius,
    padding: 14,
    fontSize: 16,
    color: colors.ink,
    textAlignVertical: "top",
  },
  count: { alignSelf: "flex-end", color: colors.muted, fontSize: 12 },
  err: { color: colors.red, fontSize: 14 },
});
