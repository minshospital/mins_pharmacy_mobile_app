import type { ComponentProps } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "./theme";

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "filled" | "outline" | "danger";
  icon?: ComponentProps<typeof Ionicons>["name"];
  busy?: boolean;
  disabled?: boolean;
  compact?: boolean;
};

export function Button({
  label,
  onPress,
  variant = "filled",
  icon,
  busy = false,
  disabled = false,
  compact = false,
}: ButtonProps) {
  const outline = variant === "outline";
  const fg = outline ? colors.primary : colors.white;
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        outline && styles.outline,
        variant === "danger" && styles.danger,
        (pressed || inactive) && styles.dim,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Ionicons name={icon} size={22} color={fg} /> : null}
          <Text style={[styles.label, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 54,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  compact: { minHeight: 44 },
  outline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.primary },
  danger: { backgroundColor: colors.danger },
  dim: { opacity: 0.7 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontSize: 17, fontWeight: "700" },
});
