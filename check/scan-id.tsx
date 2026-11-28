import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Alert, Image, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { CameraPermission } from "../src/components/CameraPermission";
import { Button, H1, P, Screen } from "../src/components/ui";
import { checkJpeg, deleteFile } from "../src/sdk/integrity";
import { keepIdPhoto, useApp } from "../src/state/store";
import { STEP } from "../src/steps";
import { colors, radius } from "../src/theme";

type Side = "front" | "back";

export default function ScanId() {
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(true);
  const { idFrontUri, idBackUri, nationalId, allowGallery, set } = useApp();

  // Only the visible screen may own the camera.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => {
        setFocused(false);
        setReady(false);
      };
    }, []),
  );

  const side: Side | null = !idFrontUri ? "front" : !idBackUri ? "back" : null;
  const idValid = /^\d{10}$/.test(nationalId);

  if (!perm) return null;
  if (!perm.granted)
    return <CameraPermission step={STEP.scanId} canAskAgain={perm.canAskAgain} onRequest={requestPerm} />;

  const store = (uri: string, s: Side) => {
    const problem = checkJpeg(uri);
    if (problem) {
      Alert.alert("Please try again", "We couldn't use that photo. Take it again with the camera.");
      return;
    }
    const kept = keepIdPhoto(uri, s);
    set(s === "front" ? { idFrontUri: kept } : { idBackUri: kept });
  };

  const capture = async () => {
    if (!cam.current || !side) return;
    setBusy(true);
    try {
      // quality 0.8 gives a JPEG. Never resize or re-encode after this point (the server checks the hash).
      const pic = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: false });
      if (pic?.uri) store(pic.uri, side);
    } catch {
      Alert.alert("Please try again", "The photo could not be taken.");
    } finally {
      setBusy(false);
    }
  };

  const pick = async () => {
    if (!side) return;
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: "images", quality: 1 });
      if (!r.canceled && r.assets[0]) store(r.assets[0].uri, side);
    } catch {
      Alert.alert("Please try again", "The photo could not be opened.");
    }
  };

  const retake = (s: Side) => {
    deleteFile(s === "front" ? idFrontUri : idBackUri);
    set(s === "front" ? { idFrontUri: null } : { idBackUri: null });
    setReady(false);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen step={STEP.scanId}>
        <H1>Scan your ID</H1>
        <P muted>
          {side === "front"
            ? "Front side of your national ID, inside the frame, with the photo clearly visible."
            : side === "back"
              ? "Now turn the card over and scan the back."
              : "Both sides captured."}
        </P>

        {side ? (
          <View style={st.frame}>
            {focused ? (
              <CameraView
                key={side}
                ref={cam}
                style={StyleSheet.absoluteFill}
                facing="back"
                onCameraReady={() => setReady(true)}
                onMountError={() => setReady(false)}
              />
            ) : null}
            <View style={st.cardGuide} pointerEvents="none" />
            <Text style={st.sideTag}>{side === "front" ? "FRONT" : "BACK"}</Text>
          </View>
        ) : null}

        {side ? (
          <Button title={`Scan ${side}`} kind="secondary" onPress={capture} loading={busy} disabled={!ready} />
        ) : null}
        {allowGallery && side ? (
          <Button kind="ghost" title={`Demo: pick ID ${side} from gallery`} onPress={pick} />
        ) : null}

        <View style={st.thumbs}>
          <Thumb uri={idFrontUri} label="Front" onRetake={() => retake("front")} />
          <Thumb uri={idBackUri} label="Back" onRetake={() => retake("back")} />
        </View>

        <Text style={st.label}>National ID number</Text>
        <TextInput
          value={nationalId}
          onChangeText={(t) => set({ nationalId: t.replace(/\D/g, "").slice(0, 10) })}
          keyboardType="number-pad"
          placeholder="10 digits"
          maxLength={10}
          style={[st.input, nationalId.length > 0 && !idValid && { borderColor: colors.red }]}
          accessibilityLabel="National ID number"
        />
        {nationalId.length > 0 && !idValid ? <Text style={st.err}>Enter all 10 digits.</Text> : null}

        <Button
          title="Continue"
          disabled={!idFrontUri || !idBackUri || !idValid}
          onPress={() => router.push("/selfie")}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Thumb({ uri, label, onRetake }: { uri: string | null; label: string; onRetake: () => void }) {
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <View style={st.thumb}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      </View>
      <Text style={st.thumbLabel}>{label}</Text>
      {uri ? <Button kind="ghost" title="Retake" onPress={onRetake} /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  frame: { aspectRatio: 1.586, borderRadius: radius, overflow: "hidden", backgroundColor: "#000" },
  cardGuide: {
    position: "absolute",
    top: "8%",
    left: "6%",
    right: "6%",
    bottom: "8%",
    borderWidth: 3,
    borderColor: "#fff",
    borderRadius: 12,
    borderStyle: "dashed",
  },
  sideTag: {
    position: "absolute",
    top: 10,
    left: 12,
    color: "#fff",
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 1,
  },
  thumbs: { flexDirection: "row", gap: 12 },
  thumb: { aspectRatio: 1.586, borderRadius: 10, overflow: "hidden", backgroundColor: colors.soft },
  thumbLabel: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  label: { fontSize: 14, fontWeight: "700", color: colors.ink, marginTop: 4 },
  input: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius,
    paddingHorizontal: 14,
    fontSize: 18,
    letterSpacing: 2,
    color: colors.ink,
  },
  err: { color: colors.red, fontSize: 13 },
});
