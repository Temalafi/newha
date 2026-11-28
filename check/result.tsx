import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api, customerMessage, techLabel } from "../src/api";
import { ApiError, type Status } from "../src/api/types";
import { IS_PROTECTED, POLL_INTERVAL_MS, POLL_WINDOW_MS } from "../src/config";
import { Button, H1, P, Screen } from "../src/components/ui";
import { clearSession, releasePhotos, resetApplication, useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors, radius } from "../src/theme";

type View_ = "processing" | "approved" | "review" | "retry_selfie" | "rejected" | "timeout" | "error" | "gone";

const screenFor = (s: Status): View_ => (s === "flagged" ? "review" : s);

export default function Result() {
  return IS_PROTECTED ? <ServerResult /> : <SimulationResult />;
}

/** Protected build: the SERVER decides. Poll /status every 2 s for up to 60 s. */
function ServerResult() {
  const { requestId, set } = useApp();
  const [view, setView] = useState<View_>("processing");
  const [error, setError] = useState<string | null>(null);
  const [lastTech, setLastTech] = useState<string | null>(null);
  const run = useRef(0); // one polling loop at a time

  const poll = useCallback(async () => {
    const id = useApp.getState().requestId;
    if (!id) return;
    const my = ++run.current;
    setView((v) => (v === "timeout" || v === "error" ? "processing" : v));
    const until = Date.now() + POLL_WINDOW_MS;
    while (run.current === my && Date.now() < until) {
      try {
        const r = await api.getStatus(id);
        if (run.current !== my) return;
        setLastTech(`status ${r.status}`);
        set({ status: r.status });
        if (r.status !== "processing") {
          const v = screenFor(r.status);
          setView(v);
          // Approved is final: the kept ID photos are no longer needed. A rejection can still be sent
          // back for a new selfie after an appeal, so its photos stay (they expire after 24 h).
          if (v === "approved") void releasePhotos();
          return;
        }
      } catch (e) {
        if (run.current !== my) return;
        setLastTech(techLabel(e));
        if (e instanceof ApiError && e.httpStatus === 404) {
          await clearSession();
          setView("gone");
          return;
        }
        // transient: keep trying inside the window
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
    if (run.current === my) setView((v) => (v === "processing" ? "timeout" : v));
  }, [set]);

  useFocusEffect(
    useCallback(() => {
      void poll();
      return () => {
        run.current += 1; // stop polling when the screen is left
      };
    }, [poll]),
  );

  if (!requestId && view === "processing") {
    return (
      <Screen>
        <H1>No application in progress</H1>
        <View style={{ flex: 1 }} />
        <Button title="Back to start" onPress={() => router.replace("/")} />
      </Screen>
    );
  }

  const checkStatus = <Button kind="secondary" title="Check status" onPress={() => void poll()} />;
  const appeal = <Button kind="ghost" title="Send an appeal" onPress={() => router.push("/appeal")} />;

  return (
    <Screen step={STEP.result}>
      {view === "processing" ? (
        <Hero icon="…" color={colors.blue} title="Checking your details" body="This usually takes a few seconds." />
      ) : null}
      {view === "approved" ? (
        <Hero icon="✓" color={colors.green} title="Your account is ready" body="Welcome to Hawiya Bank." />
      ) : null}
      {view === "review" ? (
        <Hero
          icon="…"
          color={colors.amber}
          title="Your request is under review"
          body="We'll notify you within 24 hours."
        />
      ) : null}
      {view === "retry_selfie" ? (
        <Hero icon="↺" color={colors.blue} title="Please record a new selfie" body="We need one more short video to finish." />
      ) : null}
      {view === "rejected" ? (
        <Hero
          icon="!"
          color={colors.red}
          title="We couldn't verify your identity"
          body="Please visit a branch with your national ID."
        />
      ) : null}
      {view === "timeout" ? (
        <Hero icon="…" color={colors.amber} title="This is taking longer than usual" body="Your request is saved. Check again in a moment." />
      ) : null}
      {view === "gone" ? (
        <Hero icon="!" color={colors.red} title="We couldn't find your application" body="Please start again." />
      ) : null}
      {error ? <Text style={st.err}>{error}</Text> : null}

      {useApp.getState().judgeView ? (
        <View style={st.judge}>
          <Text style={st.judgeTitle}>DEMO VIEW · no scores leave the server</Text>
          <Text style={st.judgeLine}>Request {requestId?.slice(0, 8) ?? "—"}</Text>
          <Text style={st.judgeLine}>Last response: {lastTech ?? "—"}</Text>
          <Text style={st.judgeLine}>Mode: {useApp.getState().apiMode}. Open the analyst dashboard to see the reasons.</Text>
        </View>
      ) : null}

      <View style={{ flex: 1 }} />
      <View style={{ gap: 10 }}>
        {view === "approved" ? <Button title="Go to my account" onPress={() => router.replace("/home")} /> : null}
        {view === "review" ? (
          <>
            {checkStatus}
            {appeal}
          </>
        ) : null}
        {view === "timeout" ? checkStatus : null}
        {view === "retry_selfie" ? (
          <Button
            title="Record selfie"
            onPress={() => {
              set({ retryOf: requestId, selfie: null });
              router.replace("/selfie");
            }}
          />
        ) : null}
        {view === "rejected" ? appeal : null}
        <Button
          kind="ghost"
          title="Back to start"
          onPress={() => {
            run.current += 1;
            router.replace("/");
          }}
        />
        {view === "gone" ? (
          <Button
            title="Start again"
            onPress={async () => {
              try {
                await resetApplication();
                router.replace("/");
              } catch (e) {
                setError(customerMessage(e));
              }
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}

/** Vulnerable build: local face-only simulation, clearly labelled. */
function SimulationResult() {
  const { sim, judgeView } = useApp();
  if (!sim) {
    return (
      <Screen>
        <H1>No result</H1>
        <View style={{ flex: 1 }} />
        <Button title="Back to start" onPress={() => router.replace("/")} />
      </Screen>
    );
  }
  const ok = sim.decision === "approved";
  return (
    <Screen step={STEP.result}>
      {ok ? (
        <Hero icon="✓" color={colors.green} title="Your account is ready" body="Welcome to Hawiya Bank." />
      ) : (
        <Hero icon="!" color={colors.red} title="We couldn't verify your identity" body="Please visit a branch." />
      )}
      {judgeView ? (
        <View style={st.judge}>
          <Text style={st.judgeTitle}>SIMULATION · face match only</Text>
          <Text style={st.judgeLine}>Similarity to ID photo: {Math.round(sim.similarity * 100)}%</Text>
          <Text style={st.judgeLine}>Liveness, deepfake and camera-injection checks: not in this bank.</Text>
          <Text style={st.judgeWhy}>{sim.why}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      {ok ? <Button title="Go to my account" onPress={() => router.replace("/home")} /> : null}
      <Button kind="ghost" title="Back to start" onPress={() => router.replace("/")} />
    </Screen>
  );
}

function Hero({ icon, color, title, body }: { icon: string; color: string; title: string; body: string }) {
  return (
    <View style={st.hero}>
      <View style={[st.icon, { backgroundColor: color }]}>
        <Text style={st.iconText}>{icon}</Text>
      </View>
      <H1 center>{title}</H1>
      <P muted center>
        {body}
      </P>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: "center", gap: 10, paddingVertical: 12 },
  icon: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  iconText: { color: "#fff", fontSize: 34, fontWeight: "800" },
  judge: { backgroundColor: colors.blue, borderRadius: radius, padding: 14, gap: 6 },
  judgeTitle: { color: "#9FB0CF", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  judgeLine: { color: "#DCE3F0", fontSize: 13 },
  judgeWhy: { color: "#fff", fontSize: 14, lineHeight: 20 },
  err: { color: colors.red, fontSize: 14, textAlign: "center" },
});
