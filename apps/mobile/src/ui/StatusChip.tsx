import { StyleSheet, Text, View } from "react-native";
import { presentStatus } from "../lib/order-status";
import { radius, toneColors } from "./theme";

export function StatusChip({ status }: { status: string }) {
  const { chip, tone } = presentStatus(status);
  const { fg, bg } = toneColors[tone];
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color: fg }]}>{chip}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: "flex-start",
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  text: { fontSize: 13, fontWeight: "600" },
});
