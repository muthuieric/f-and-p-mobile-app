import { Text, TouchableOpacity } from "react-native";

export function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className={`h-12 flex-1 items-center justify-center rounded-xl border ${active ? "border-blue-700 bg-blue-700" : "border-slate-300 bg-white"}`}
    >
      <Text className={`text-base font-bold ${active ? "text-white" : "text-slate-800"}`}>{label}</Text>
    </TouchableOpacity>
  );
}
