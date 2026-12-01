import { StyleSheet, Text, View } from "react-native";
import { Wordmark } from "../../src/ui/art/brand";
import { Card } from "../../src/ui/Card";
import { Header } from "../../src/ui/Header";
import { Screen } from "../../src/ui/Screen";
import { colors, PHARMACY_INFO } from "../../src/ui/theme";

export default function AboutScreen() {
  return (
    <Screen header={<Header title="About Us" back />} waves>
      <View style={styles.brand}>
        <Wordmark size="lg" showTagline />
      </View>
      <Text style={styles.body}>
        {PHARMACY_INFO.name} delivers medicines from our licensed pharmacy to your home. A
        registered pharmacist checks every prescription before it is packed.
      </Text>
      <Card>
        <Detail label="Pharmacy licence no." value={PHARMACY_INFO.licenceNumber} />
        <Detail label="Registered pharmacist" value={PHARMACY_INFO.pharmacist} />
        <Detail label="Address" value={PHARMACY_INFO.address} />
      </Card>
    </Screen>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", paddingVertical: 16 },
  body: { fontSize: 16, color: colors.text, lineHeight: 24 },
  detail: { gap: 2, paddingVertical: 4 },
  label: { fontSize: 13, color: colors.muted },
  value: { fontSize: 16, fontWeight: "600", color: colors.text },
});
