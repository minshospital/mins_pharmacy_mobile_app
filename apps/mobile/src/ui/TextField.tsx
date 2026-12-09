import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius } from "./theme";

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  secure?: boolean;
  hint?: string;
} & Pick<
  TextInputProps,
  "keyboardType" | "autoComplete" | "textContentType" | "autoCapitalize" | "returnKeyType"
>;

export function TextField({ label, secure = false, hint, ...input }: TextFieldProps) {
  const [hidden, setHidden] = useState(secure);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.box}>
        <TextInput
          {...input}
          accessibilityLabel={label}
          style={styles.input}
          secureTextEntry={hidden}
          autoCorrect={false}
          placeholderTextColor={colors.faint}
        />
        {secure ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
            hitSlop={10}
          >
            <Ionicons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={22}
              color={colors.muted}
            />
          </Pressable>
        ) : null}
      </View>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: colors.muted },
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
  input: { flex: 1, fontSize: 17, color: colors.text },
  hint: { fontSize: 13, color: colors.muted },
});
