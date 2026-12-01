import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, shadow } from "./theme";

// The raised centre button of the tab bar. It opens the new-order screen instead of a tab.
export function UploadTabButton() {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Upload a prescription"
      onPress={() => router.push("/orders/new")}
      style={styles.wrap}
    >
      <View style={styles.circle}>
        <Ionicons name="camera" size={28} color={colors.white} />
      </View>
      <Text style={styles.label}>Upload</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "flex-end", paddingBottom: 8 },
  circle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginTop: -26,
    backgroundColor: colors.primary,
    borderWidth: 4,
    borderColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 2 },
});
