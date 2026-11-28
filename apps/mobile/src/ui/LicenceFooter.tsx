import { StyleSheet, Text, View } from "react-native";
import { colors, PHARMACY_INFO } from "./theme";

export function LicenceFooter() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.text}>Pharmacy Licence No.: {PHARMACY_INFO.licenceNumber}</Text>
      <Text style={styles.text}>{PHARMACY_INFO.pharmacist}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 2, paddingVertical: 8 },
  text: { fontSize: 12, color: colors.muted },
});
