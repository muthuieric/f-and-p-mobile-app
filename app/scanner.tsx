import { useIsFocused } from "@react-navigation/native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import { useShipmentApi } from "@/hooks/useShipmentApi";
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
  // The camera reports the same code many times a second
  const handling = useRef(false);
  const { updateStatus } = useShipmentApi();
  const step = nextStep({ status, acceptedAt: "accepted" });

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setAppActive(state === "active"));
    return () => subscription.remove();
  }, []);

  const onScan = async ({ data }: { data: string }) => {
    if (handling.current || !step || step.kind === "accept") return;
    handling.current = true;
    if (!scanMatches(data, trackingNumber)) {
      buzz(Haptics.NotificationFeedbackType.Error);
      setProblem(`That's a different package. Look for ${trackingNumber}.`);
      return;
    }
    if (step.kind === "proof") {
      buzz(Haptics.NotificationFeedbackType.Success);
      router.replace({ pathname: "/signature", params: { shipmentId, trackingNumber } });
      return;
    }
    setSaving(true);
    try {
      await updateStatus(shipmentId, step.to);
      buzz(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (error) {
      buzz(Haptics.NotificationFeedbackType.Error);
      setProblem(errorMessage(error));
      setSaving(false);
    }
  };
  const scanAgain = () => {
    setProblem(null);
    handling.current = false;
  };

  if (!permission) return <View className="flex-1 bg-black" />;
  if (!permission.granted) {
    return (
      <SafeAreaView className="flex-1 bg-slate-100">
        <View className="flex-1 justify-center gap-3 p-6">
        <Text accessibilityRole="header" className="text-center text-xl font-bold text-slate-950">Allow the camera to scan labels</Text>
        <Text className="mb-3 text-center text-base text-slate-800">Scanning checks that you have the right package.</Text>
        <Button title={permission.canAskAgain ? "Allow camera" : "Open phone settings"} onPress={() => void (permission.canAskAgain ? requestPermission() : Linking.openSettings())} />
        <Button title="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <View className="flex-1 bg-black">
      {isFocused && appActive && (
        <CameraView onBarcodeScanned={problem || saving ? undefined : onScan} barcodeScannerSettings={{ barcodeTypes: ["qr", "code128"] }} style={{ flex: 1 }} />
      )}
      <SafeAreaView className="absolute inset-0 justify-between" pointerEvents="box-none">
        <View className="flex-row items-center bg-black/70 px-2 py-2">
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close scanner" onPress={() => router.back()} className="h-12 w-12 items-center justify-center">
            <X size={28} color="white" />
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="text-lg font-bold text-white">{step && step.kind !== "accept" ? step.hint : "Nothing to scan"}</Text>
            <Text className="text-base text-white">{trackingNumber}</Text>
          </View>
        </View>
        <View pointerEvents="none" className="h-64 w-64 self-center rounded-3xl border-4 border-white" />
        <View className="min-h-32 justify-center bg-black/70 p-4">
          {saving ? (
            <View accessibilityLiveRegion="polite" className="flex-row items-center justify-center">
              <ActivityIndicator color="white" />
              <Text className="ml-3 text-lg font-bold text-white">Saving…</Text>
            </View>
          ) : problem ? (
            <>
              <Text accessibilityRole="alert" className="mb-3 text-center text-lg font-bold text-white">{problem}</Text>
              <Button title="Scan again" onPress={scanAgain} />
            </>
          ) : (
            <Text className="text-center text-base text-white">Hold the label inside the frame</Text>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}
