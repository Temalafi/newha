import { Linking, View } from "react-native";
import { Button, H1, P, Screen } from "./ui";

export function CameraPermission({
  canAskAgain,
  onRequest,
  step,
}: {
  canAskAgain: boolean;
  onRequest: () => void;
  step: number;
}) {
  return (
    <Screen step={step}>
      <H1>Camera access needed</H1>
      <P muted>We need the camera to scan your ID and record a short selfie. Nothing is recorded until you press the button.</P>
      <View style={{ flex: 1 }} />
      {canAskAgain ? (
        <Button title="Allow camera" onPress={onRequest} />
      ) : (
        <Button title="Open settings" onPress={() => Linking.openSettings()} />
      )}
    </Screen>
  );
}
