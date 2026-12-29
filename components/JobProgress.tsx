import { Check } from "lucide-react-native";
import { Text, View } from "react-native";
import { JOB_STEPS, stepsDone } from "@/lib/flow";
import type { Shipment } from "@/types";

/** The whole job at a glance, in the same style as the customer's tracking page. */
export function JobProgress({ task }: { task: Shipment }) {
  const done = stepsDone(task);
  const finished = done === JOB_STEPS.length;
  return (
    <View
      accessible
      accessibilityLabel={finished ? "All steps done" : `Step ${done + 1} of ${JOB_STEPS.length}: ${JOB_STEPS[done]}`}
      className="mb-4 flex-row rounded-3xl bg-white px-2 py-4"
    >
      {JOB_STEPS.map((label, i) => (
        <View key={label} className="flex-1 items-center">
          {i > 0 && <View className={`absolute right-1/2 top-3 h-0.5 w-full ${i <= done ? "bg-ink" : "bg-stone-300"}`} />}
          <View className={`h-6 w-6 items-center justify-center rounded-full border-2 ${i < done ? "border-ink bg-ink" : i === done ? "border-ink bg-brand" : "border-stone-400 bg-white"}`}>
            {i < done && <Check size={14} color="#ffffff" strokeWidth={3} />}
          </View>
          <Text numberOfLines={1} className={`mt-1.5 text-xs ${i === done ? "font-bold text-ink" : "text-stone-700"}`}>{label}</Text>
        </View>
      ))}
    </View>
  );
}
