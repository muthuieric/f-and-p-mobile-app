import { AlertTriangle, Archive, CheckCircle, Clock, PackageCheck, Truck, type LucideIcon } from "lucide-react-native";
import { Text, View } from "react-native";
import type { ShipmentStatus } from "@/types";

/** Text colours have at least 4.5:1 contrast on their background, to stay readable in sunlight. */
const STATUS: Record<ShipmentStatus, { label: string; fg: string; bg: string; Icon: LucideIcon }> = {
  Pending: { label: "To pick up", fg: "#78350f", bg: "#fef3c7", Icon: Clock },
  Collected: { label: "Collected", fg: "#0c4a6e", bg: "#e0f2fe", Icon: PackageCheck },
  Warehouse: { label: "In warehouse", fg: "#4c1d95", bg: "#ede9fe", Icon: Archive },
  "In Transit": { label: "On the way", fg: "#1e3a8a", bg: "#dbeafe", Icon: Truck },
  Delivered: { label: "Delivered", fg: "#064e3b", bg: "#d1fae5", Icon: CheckCircle },
  Failed: { label: "Failed", fg: "#7f1d1d", bg: "#fee2e2", Icon: AlertTriangle },
};

export function StatusBadge({ status }: { status: ShipmentStatus }) {
  const { label, fg, bg, Icon } = STATUS[status];
  return (
    <View style={{ backgroundColor: bg }} className="flex-row items-center self-start rounded-full px-3 py-1.5">
      <Icon size={14} color={fg} />
      <Text style={{ color: fg }} className="ml-1.5 text-sm font-bold">{label}</Text>
    </View>
  );
}
