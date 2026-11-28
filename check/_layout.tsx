import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { loadPersisted } from "../src/state/store";

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadPersisted().finally(() => setReady(true));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {ready ? (
        <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
          <Stack.Screen name="demo" options={{ presentation: "modal" }} />
          {/* No swipe-back into a finished upload or a running recording. */}
          <Stack.Screen name="result" options={{ gestureEnabled: false }} />
          <Stack.Screen name="selfie" options={{ gestureEnabled: false }} />
        </Stack>
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
        </View>
      )}
    </SafeAreaProvider>
  );
}
