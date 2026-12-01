import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { formatIst } from "@minshospital/shared/display";
import type { TimelineStep } from "../lib/order-status";
import { colors } from "./theme";

type TimelineProps = {
  steps: TimelineStep[];
  // Extra content shown under one step, such as the quote total.
  renderExtra?: (index: number) => ReactNode;
};

export function Timeline({ steps, renderExtra }: TimelineProps) {
  return (
    <View>
      {steps.map((step, index) => {
        const next = steps[index + 1];
        const extra = renderExtra?.(index);
        return (
          <View key={step.label} style={styles.item}>
            <View style={styles.rail}>
              <Dot state={step.state} />
              {next ? (
                <View style={[styles.line, next.state !== "pending" && styles.lineOn]} />
              ) : null}
            </View>
            <View style={styles.body}>
              <Text style={[styles.label, step.state === "pending" && styles.labelPending]}>
                {step.label}
              </Text>
              {step.at ? <Text style={styles.time}>{formatIst(step.at)}</Text> : null}
              {extra ? <View style={styles.extra}>{extra}</View> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Dot({ state }: { state: TimelineStep["state"] }) {
  if (state === "done") {
    return (
      <View style={[styles.dot, styles.dotDone]}>
        <Ionicons name="checkmark" size={16} color={colors.white} />
      </View>
    );
  }
  if (state === "current") return <View style={[styles.dot, styles.dotCurrent]} />;
  return <View style={styles.dotPending} />;
}

const styles = StyleSheet.create({
  item: { flexDirection: "row", gap: 14 },
  rail: { width: 26, alignItems: "center" },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  lineOn: { backgroundColor: colors.primaryLight },
  dot: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  dotDone: { backgroundColor: colors.primary },
  dotCurrent: {
    backgroundColor: colors.primaryLight,
    borderWidth: 4,
    borderColor: colors.mintStrong,
  },
  dotPending: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginVertical: 6,
    backgroundColor: colors.faint,
  },
  body: { flex: 1, paddingBottom: 20, gap: 2 },
  label: { fontSize: 16, fontWeight: "700", color: colors.text },
  labelPending: { fontWeight: "500", color: colors.muted },
  time: { fontSize: 13, color: colors.muted },
  extra: { marginTop: 10 },
});
