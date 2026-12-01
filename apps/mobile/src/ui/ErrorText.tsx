import { StyleSheet, Text } from "react-native";
import { colors } from "./theme";

export function ErrorText({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={styles.text}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.danger, fontSize: 15, textAlign: "center" },
});
