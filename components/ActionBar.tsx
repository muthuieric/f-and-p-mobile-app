import { AlertTriangle, Check, QrCode } from "lucide-react-native";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import type { NextStep } from "@/lib/flow";

/** The rider's controls: one large next step within thumb reach, and a way to report a problem. */
export function ActionBar({ step, busy, onNext, onProblem }: { step: NextStep; busy: boolean; onNext: () => void; onProblem: () => void }) {
  const Icon = step.kind === "accept" ? Check : QrCode;
  return (
    <View className="flex-row gap-3 bg-white px-4 py-3">
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Report a problem"
        disabled={busy}
        onPress={onProblem}
        className="h-16 w-20 items-center justify-center rounded-2xl border-2 border-red-700 bg-white"
      >
        <AlertTriangle size={22} color="#991b1b" />
        <Text className="text-xs font-bold text-red-800">Problem</Text>
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={onNext}
        className="h-16 flex-1 flex-row items-center justify-center rounded-2xl bg-brand"
      >
        {busy ? <ActivityIndicator color="#14110f" /> : <Icon size={24} color="#14110f" />}
        <Text className="ml-3 text-lg font-extrabold text-ink">{step.label}</Text>
      </TouchableOpacity>
    </View>
  );
}
