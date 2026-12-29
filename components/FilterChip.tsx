import { Text, TouchableOpacity } from "react-native";

export function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className={`h-12 flex-1 items-center justify-center rounded-xl ${active ? "bg-brand" : "bg-ink-raised"}`}
    >
      <Text className={`text-base font-bold ${active ? "text-ink" : "text-white"}`}>{label}</Text>
    </TouchableOpacity>
  );
}
