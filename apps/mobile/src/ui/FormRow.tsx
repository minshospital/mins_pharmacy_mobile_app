import type { ComponentProps } from "react";
import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./theme";

type FormRowProps = {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number | undefined;
};

export function FormRow({ icon, label, ...input }: FormRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.labelCell}>
        <Ionicons name={icon} size={18} color={colors.muted} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <TextInput
        {...input}
        accessibilityLabel={label}
        placeholderTextColor={colors.faint}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  labelCell: {
    width: "44%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 8,
    alignSelf: "stretch",
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  label: { fontSize: 14, color: colors.muted, flexShrink: 1 },
  input: { flex: 1, fontSize: 16, color: colors.text, paddingHorizontal: 12, paddingVertical: 12 },
});
