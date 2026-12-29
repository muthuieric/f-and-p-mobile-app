import { Link } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Text, TouchableOpacity, View } from "react-native";
import { kes, mustCollect } from "@/lib/due";
import { formatTime, formatWindow } from "@/lib/format";
import { isDone } from "@/lib/flow";
import type { Shipment } from "@/types";
import { StatusBadge } from "./StatusBadge";

/** One end of the route. The stop the rider goes to next is the large one. */
function Point({ place, person, next, last }: { place: string; person: string; next: boolean; last?: boolean }) {
  return (
    <View className="flex-row">
      <View className="mr-3 w-4 items-center pt-1.5">
        <View className={`h-3.5 w-3.5 rounded-full border-2 border-ink ${last ? "bg-brand" : "bg-white"}`} />
        {!last && <View className="mt-1 w-0.5 flex-1 bg-stone-300" />}
      </View>
      <View className={`flex-1 ${last ? "" : "pb-4"}`}>
        <Text className={next ? "font-display text-2xl text-ink" : "text-base text-stone-700"} numberOfLines={2}>{place}</Text>
        <Text className={next ? "text-base text-stone-800" : "text-sm text-stone-600"}>{person}</Text>
      </View>
    </View>
  );
}

export function TaskItem({ item, unsent, stop }: { item: Shipment; unsent: boolean; stop?: number }) {
  const pickingUp = item.status === "Pending";
  const collect = mustCollect(item);
  const planned = isDone(item.status) ? null : pickingUp ? formatWindow(item.pickupFrom, item.pickupTo) : formatWindow(item.deliverFrom, item.deliverTo);
  return (
    <Link href={{ pathname: "/(tabs)/[id]", params: { id: item.id } }} asChild>
      <TouchableOpacity accessibilityRole="button" className="mb-3 rounded-3xl bg-white p-5">
        <View className="mb-4 flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            {stop != null && <Text className="rounded-full bg-ink px-3 py-1.5 text-sm font-bold text-white">Stop {stop}</Text>}
            <StatusBadge status={item.status} />
          </View>
          <Text className="text-sm text-stone-600">{formatTime(item.deliveredAt ?? item.updatedAt)}</Text>
        </View>
        <Point place={item.pickupAddress ?? "Pickup address not given"} person={item.senderName ?? item.sender} next={pickingUp} />
        <Point last place={item.destination} person={item.receiverName} next={!pickingUp} />
        <View className="mt-4 flex-row items-center border-t border-stone-200 pt-3">
          <View className="flex-1">
            <Text className="text-sm font-semibold text-stone-700">{item.trackingNumber}</Text>
            {pickingUp && !item.acceptedAt && <Text className="mt-1 text-sm font-bold text-brand-strong">New job, not accepted yet</Text>}
            {unsent && <Text className="mt-1 text-sm font-bold text-amber-900">Not sent yet</Text>}
            {planned && <Text className="mt-1 text-sm font-bold text-ink">{pickingUp ? "Collect" : "Deliver"} {planned}</Text>}
            {collect !== null && collect > 0 && <Text className="mt-1 text-sm font-bold text-amber-900">Collect {kes(collect)}</Text>}
            {item.failureReason && <Text className="mt-1 text-sm text-red-800">{item.failureReason}</Text>}
          </View>
          <ChevronRight size={22} color="#14110f" />
        </View>
      </TouchableOpacity>
    </Link>
  );
}
