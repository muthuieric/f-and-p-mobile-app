import { Text, View } from "react-native";

/** The F&P mark: the name on a strip of courier tape, as on the web app. */
export function Logo() {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="F&P" className="bg-brand px-5 py-2" style={{ transform: [{ skewX: "-12deg" }] }}>
      <Text className="font-display text-5xl text-ink" style={{ transform: [{ skewX: "12deg" }] }}>F&amp;P</Text>
    </View>
  );
}
