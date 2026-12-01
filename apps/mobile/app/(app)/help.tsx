import { Linking, StyleSheet, Text } from "react-native";
import { Button } from "../../src/ui/Button";
import { Card } from "../../src/ui/Card";
import { Header } from "../../src/ui/Header";
import { Screen } from "../../src/ui/Screen";
import { colors, PHARMACY_INFO } from "../../src/ui/theme";

export default function HelpScreen() {
  const dial = PHARMACY_INFO.phone.replace(/\s/g, "");
  return (
    <Screen header={<Header title="Help & Support" back />}>
      <Card>
        <Text style={styles.title}>Need help with an order?</Text>
        <Text style={styles.body}>
          Call the pharmacy and quote the date of your order. Our pharmacist can answer questions
          about your prescription, quote or delivery.
        </Text>
        <Text style={styles.phone}>{PHARMACY_INFO.phone}</Text>
        <Button
          label="Call the Pharmacy"
          icon="call"
          onPress={() => void Linking.openURL(`tel:${dial}`)}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  body: { fontSize: 16, color: colors.text, lineHeight: 23 },
  phone: { fontSize: 20, fontWeight: "700", color: colors.primary, marginVertical: 4 },
});
