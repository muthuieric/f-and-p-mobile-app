import { useFocusEffect } from "expo-router";
import { Star } from "lucide-react-native";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Button from "@/components/ui/Button";
import { useShipmentApi } from "@/hooks/useShipmentApi";
import { kes } from "@/lib/due";
import { weekLabel } from "@/lib/format";
import { errorMessage } from "@/lib/http";
import type { Earnings } from "@/types";

export default function EarningsScreen() {
  const { getEarnings } = useShipmentApi();
  const [data, setData] = useState<Earnings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await getEarnings());
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [getEarnings]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const [now, ...before] = data?.weeks ?? [];
  const most = Math.max(1, ...(data?.weeks ?? []).map((w) => w.jobs));
  return (
    <SafeAreaView className="flex-1 bg-ink" edges={["top"]}>
      <View className="px-4 pb-4 pt-4">
        <Text accessibilityRole="header" className="font-display text-5xl text-white">This week</Text>
      </View>
      <ScrollView
        className="bg-ground"
        contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />}
      >
        {error && (
          <View className="mb-4 gap-3 rounded-2xl border border-amber-400 bg-amber-100 p-4">
            <Text accessibilityRole="alert" className="text-base font-semibold text-amber-950">{error}</Text>
            {!data && <Button title="Try again" onPress={() => void load()} />}
          </View>
        )}
        {!data && !error && <View accessibilityLabel="Loading" className="h-40 rounded-3xl bg-stone-200" />}
        {data && now && (
          <>
            <View className="mb-4 rounded-3xl bg-white p-5">
              <Text className="font-display text-6xl text-ink">{data.enabled ? kes(now.amount) : now.jobs}</Text>
              <Text className="mt-1 text-base text-stone-800">{data.enabled ? `for ${now.jobs} ${now.jobs === 1 ? "delivery" : "deliveries"} since Monday` : `${now.jobs === 1 ? "delivery" : "deliveries"} since Monday`}</Text>
            </View>
            <View className="mb-4 flex-row items-center rounded-3xl bg-white p-5">
              <Star size={28} color="#14110f" fill={data.rating ? "#ff5a1f" : "transparent"} />
              <Text className="ml-3 flex-1 text-base text-ink">
                {data.rating ? <><Text className="font-bold">{data.rating} of 5</Text> from {data.ratings} {data.ratings === 1 ? "customer" : "customers"}</> : "No ratings yet. Customers can rate you after a delivery."}
              </Text>
            </View>
            <View className="rounded-3xl bg-white p-5">
              <Text className="mb-2 text-lg font-bold text-ink">Earlier weeks</Text>
              {before.map((w) => (
                <View key={w.week} accessible className="border-t border-stone-200 py-3">
                  <View className="flex-row justify-between">
                    <Text className="text-base text-ink">{weekLabel(w.week)}</Text>
                    <Text className="text-base font-bold text-ink">{data.enabled && w.amount ? kes(w.amount) : ""}</Text>
                  </View>
                  <Text className="text-sm text-stone-700">{w.jobs === 1 ? "1 delivery" : `${w.jobs} deliveries`}</Text>
                  <View className="mt-1.5 h-2 rounded-r bg-ink" style={{ width: `${(w.jobs / most) * 100}%` }} />
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
