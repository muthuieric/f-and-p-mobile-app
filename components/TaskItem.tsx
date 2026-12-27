import { Link } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Text, TouchableOpacity, View } from "react-native";
import { formatTime } from "@/lib/format";
import type { Shipment } from "@/types";
import { StatusBadge } from "./StatusBadge";

export function TaskItem({ item }: { item: Shipment }) {
  const pickingUp = item.status === "Pending";
  const place = pickingUp ? item.pickupAddress ?? "Pickup address not given" : item.destination;
  const person = pickingUp ? item.senderName ?? item.sender : item.receiverName;
  const collect = item.paymentMethod === "COD" && item.paymentStatus !== "Paid" && item.amountDue != null && item.status !== "Failed";
  return (
    <Link href={{ pathname: "/(tabs)/[id]", params: { id: item.id } }} asChild>
      <TouchableOpacity accessibilityRole="button" className="mb-3 flex-row items-center rounded-2xl border border-slate-300 bg-white p-4">
        <View className="flex-1">
          <View className="mb-2 flex-row items-center justify-between">
            <StatusBadge status={item.status} />
            <Text className="text-sm text-slate-600">{formatTime(item.deliveredAt ?? item.updatedAt)}</Text>
          </View>
          <Text className="text-lg font-bold text-slate-950" numberOfLines={2}>{place}</Text>
          <Text className="mt-0.5 text-base text-slate-700">{pickingUp ? "From" : "To"} {person}</Text>
          <Text className="mt-1 text-sm font-semibold text-slate-600">{item.trackingNumber}</Text>
          {pickingUp && !item.acceptedAt && <Text className="mt-1 text-sm font-bold text-blue-700">New job, not accepted yet</Text>}
          {collect && <Text className="mt-1 text-sm font-bold text-amber-900">Collect KES {Number(item.amountDue).toLocaleString()}</Text>}
          {item.failureReason && <Text className="mt-1 text-sm text-red-800">{item.failureReason}</Text>}
        </View>
        <ChevronRight size={22} color="#475569" />
      </TouchableOpacity>
    </Link>
  );
}
