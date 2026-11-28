import { useRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "./theme";

const LENGTH = 6;

type OtpInputProps = {
  value: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
};

// One hidden input drives six boxes, so paste and SMS autofill work like a normal field.
export function OtpInput({ value, onChange, onComplete }: OtpInputProps) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  function handleChange(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, LENGTH);
    onChange(digits);
    if (digits.length === LENGTH) onComplete(digits);
  }

  return (
    <Pressable onPress={() => input.current?.focus()} style={styles.row}>
      {Array.from({ length: LENGTH }, (_, i) => {
        const active = i === Math.min(value.length, LENGTH - 1);
        return (
          <View key={i} style={[styles.box, active && styles.active]}>
            <Text style={styles.digit}>{value[i] ?? ""}</Text>
          </View>
        );
      })}
      <TextInput
        ref={input}
        accessibilityLabel="6 digit code"
        value={value}
        onChangeText={handleChange}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={LENGTH}
        autoFocus
        caretHidden
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  box: {
    flex: 1,
    aspectRatio: 0.85,
    maxWidth: 52,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  active: { borderColor: colors.primary },
  digit: { fontSize: 22, fontWeight: "700", color: colors.text },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
