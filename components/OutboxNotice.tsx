import { CloudOff } from "lucide-react-native";
import { Alert, Text, View } from "react-native";
import Button from "@/components/ui/Button";
import { useOutbox } from "@/hooks/useOutbox";
import { summarize } from "@/lib/outbox";

/** What is still on this phone only, for one job or for all of them. */
export function OutboxNotice({ shipmentId }: { shipmentId?: string }) {
  const { outbox, state } = useOutbox();
  const { waiting, problems } = summarize(state.entries, shipmentId);
  if (!outbox || (!waiting && !problems.length)) return null;

  const remove = (id: string, trackingNumber: string) =>
    Alert.alert("Remove unsent work?", `Everything not sent yet for ${trackingNumber} is erased from this phone, including any signature.`, [
      { text: "Keep it", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void outbox.discard(id) },
    ]);

  return (
    <View accessibilityLiveRegion="polite" className="mb-4 gap-3">
      {problems.map((p) => (
        <View key={p.shipmentId} className="rounded-2xl border border-red-700 bg-red-50 p-4">
          <Text accessibilityRole="alert" className="text-base font-bold text-red-950">{p.trackingNumber} wasn&apos;t updated</Text>
          <Text className="mb-3 mt-1 text-base text-red-950">{p.message}</Text>
          <View className="flex-row gap-3">
            <View className="flex-1"><Button title="Remove" variant="secondary" onPress={() => remove(p.shipmentId, p.trackingNumber)} /></View>
            <View className="flex-1"><Button title="Try again" variant="outline" onPress={() => void outbox.retry(p.shipmentId)} /></View>
          </View>
        </View>
      ))}
      {waiting > 0 && (
        <View className="flex-row items-center rounded-2xl border border-amber-400 bg-amber-100 p-4">
          <CloudOff size={22} color="#451a03" />
          <Text className="ml-3 flex-1 text-base font-semibold text-amber-950">
            {waiting === 1 ? "1 update is" : `${waiting} updates are`} saved on this phone. Open the app when you have a signal to send {waiting === 1 ? "it" : "them"}.
          </Text>
        </View>
      )}
    </View>
  );
}
