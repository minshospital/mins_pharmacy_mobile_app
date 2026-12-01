import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SuccessCheck } from "../../../src/ui/art/illustrations";
import { Button } from "../../../src/ui/Button";
import { Screen } from "../../../src/ui/Screen";
import { colors } from "../../../src/ui/theme";

export default function SubmittedScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  return (
    <Screen waves centered scroll={false}>
      <View style={styles.wrap}>
        <SuccessCheck size={170} />
        <Text style={styles.title}>Prescription Submitted!</Text>
        <Text style={styles.message}>
          Your prescription has been successfully submitted. A pharmacist will review it shortly.
        </Text>
      </View>
      <Button label="Back to Home" onPress={() => router.replace("/")} />
      {id ? (
        <Button
          label="View Order"
          variant="outline"
          onPress={() => router.replace({ pathname: "/orders/[id]", params: { id } })}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 12, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: "700", color: colors.text, textAlign: "center" },
  message: { fontSize: 16, color: colors.muted, textAlign: "center", lineHeight: 23 },
});
