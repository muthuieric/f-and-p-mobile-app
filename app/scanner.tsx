import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Flashlight, FlashlightOff, Keyboard, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Linking, Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import { useOutbox } from "@/hooks/useOutbox";
import { nextStep, scanMatches } from "@/lib/flow";
import { errorMessage } from "@/lib/http";
import type { ShipmentStatus } from "@/types";

const buzz = (type: Haptics.NotificationFeedbackType) => void Haptics.notificationAsync(type).catch(() => undefined);

export default function ScannerScreen() {
  const { shipmentId, trackingNumber, status } = useLocalSearchParams<{ shipmentId: string; trackingNumber: string; status: ShipmentStatus }>();
  const router = useRouter();
  const isFocused = useIsFocused();
  const [permission, requestPermission] = useCameraPermissions();
  const [appActive, setAppActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [torch, setTorch] = useState(false);
  // For labels that are torn, wet or smudged
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  // The camera reports the same code many times a second
  const handling = useRef(false);
  const { outbox } = useOutbox();
  const step = nextStep({ status, acceptedAt: "accepted" });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setAppActive(state === "active"));
    return () => subscription.remove();
  }, []);

  const onScan = async ({ data }: { data: string }) => {
    if (handling.current || !outbox || !step || step.kind === "accept") return;
    handling.current = true;
    if (!scanMatches(data, trackingNumber)) {
      buzz(Haptics.NotificationFeedbackType.Error);
      setProblem(typing ? `That number doesn't match. This job is ${trackingNumber}.` : `That's a different package. Look for ${trackingNumber}.`);
      return;
    }
    if (step.kind === "proof") {
      buzz(Haptics.NotificationFeedbackType.Success);
      router.replace({ pathname: "/signature", params: { shipmentId, trackingNumber } });
      return;
    }
    setSaving(true);
    try {
      // Without a signal it is saved, and the job screen says so
      await outbox.perform({ id: shipmentId, trackingNumber }, { kind: "status", status: step.to });
      buzz(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (error) {
      buzz(Haptics.NotificationFeedbackType.Error);
      setProblem(errorMessage(error));
      setSaving(false);
    }
  };
  const submitTyped = () => void onScan({ data: typed.replace(/\s/g, "") });
  const scanAgain = () => {
    setProblem(null);
    handling.current = false;
  };

  if (!permission) return <View className="flex-1 bg-black" />;
  if (!permission.granted && !typing) {
    return (
      <SafeAreaView className="flex-1 bg-ground">
        <View className="flex-1 justify-center gap-3 p-6">
        <Text accessibilityRole="header" className="text-center font-display text-4xl text-ink">Allow the camera to scan labels</Text>
        <Text className="mb-3 text-center text-base text-stone-800">Scanning checks that you have the right package.</Text>
        <Button title={permission.canAskAgain ? "Allow camera" : "Open phone settings"} onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())} />
        <Button title="Type the number instead" variant="outline" onPress={() => setTyping(true)} />
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-black">
      {isFocused && appActive && !typing && (
        <CameraView enableTorch={torch} onBarcodeScanned={problem || saving ? undefined : onScan} barcodeScannerSettings={{ barcodeTypes: ["qr", "code128"] }} style={{ flex: 1 }} />
      )}
      <SafeAreaView className="absolute inset-0" pointerEvents="box-none">
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} className="flex-1 justify-between" pointerEvents="box-none">
        <View className="flex-row items-center bg-ink px-2 py-3">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close scanner" onPress={() => router.back()} className="h-12 w-12 items-center justify-center">
            <X size={28} color="white" />
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="font-display text-2xl text-white">{step && step.kind !== "accept" ? step.hint : "Nothing to scan"}</Text>
            <Text className="text-base text-white">{trackingNumber}</Text>
          </View>
          {!typing && (
            <TouchableOpacity accessibilityRole="switch" accessibilityLabel="Torch" accessibilityState={{ checked: torch }} onPress={() => setTorch((on) => !on)} className={`h-12 w-12 items-center justify-center rounded-xl ${torch ? "bg-brand" : ""}`}>
              {torch ? <Flashlight size={24} color="#14110f" /> : <FlashlightOff size={24} color="white" />}
            </TouchableOpacity>
          )}
        </View>
        {!typing && <View pointerEvents="none" className="h-64 w-64 self-center rounded-3xl border-4 border-brand" />}
        <View className="min-h-32 justify-center bg-ink p-4">
          {saving ? (
            <View accessibilityLiveRegion="polite" className="flex-row items-center justify-center">
              <ActivityIndicator color="white" />
              <Text className="ml-3 text-lg font-bold text-white">Saving…</Text>
            </View>
          ) : problem ? (
            <>
              <Text accessibilityRole="alert" className="mb-3 text-center text-lg font-bold text-white">{problem}</Text>
              <Button title={typing ? "Try again" : "Scan again"} onPress={scanAgain} />
            </>
          ) : typing ? (
            <>
              <Text className="mb-2 text-base text-white">Type the number printed on the label</Text>
              <TextInput
                autoFocus
                accessibilityLabel="Number printed on the label"
                value={typed}
                onChangeText={setTyped}
                onSubmitEditing={submitTyped}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={30}
                className="mb-3 h-14 rounded-xl bg-white px-4 text-xl font-bold text-ink"
              />
              <View className="flex-row gap-3">
                <View className="flex-1"><Button title="Use camera" variant="secondary" onPress={() => setTyping(false)} /></View>
                <View className="flex-1"><Button title="Check" disabled={!typed.trim()} onPress={submitTyped} /></View>
              </View>
            </>
          ) : (
            <>
              <Text className="mb-1 text-center text-base text-white">Hold the label inside the frame</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => setTyping(true)} className="h-12 flex-row items-center justify-center">
                <Keyboard size={20} color="white" />
                <Text className="ml-2 text-base font-bold text-white underline">Can&apos;t scan it? Type the number</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
