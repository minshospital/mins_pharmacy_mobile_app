import { StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "./theme";

export function PhoneInput(props: { value: string; onChangeText: (text: string) => void }) {
  return (
    <View style={styles.box}>
      <Text style={styles.prefix}>+91</Text>
      <View style={styles.divider} />
      <TextInput
        accessibilityLabel="Mobile number"
        style={styles.input}
        keyboardType="phone-pad"
        placeholder="98765 43210"
        placeholderTextColor={colors.faint}
        value={props.value}
        onChangeText={props.onChangeText}
        maxLength={14}
        autoComplete="tel"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    minHeight: 56,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
  },
  prefix: { fontSize: 17, fontWeight: "600", color: colors.text },
  divider: { width: 1, height: 24, backgroundColor: colors.border, marginHorizontal: 12 },
  input: { flex: 1, fontSize: 17, color: colors.text, letterSpacing: 0.5 },
});
