import { useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useAddresses } from "../../../src/hooks/useAddresses";
import { formatIndianPhone } from "../../../src/lib/phone";
import { Button } from "../../../src/ui/Button";
import { ErrorText } from "../../../src/ui/ErrorText";
import { Header } from "../../../src/ui/Header";
import { Screen } from "../../../src/ui/Screen";
import { LoadingState } from "../../../src/ui/States";
import { colors } from "../../../src/ui/theme";

export default function AddressesScreen() {
  const router = useRouter();
  const { addresses, loading, error, refresh } = useAddresses();

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const footer = (
    <Button label="Add an Address" icon="add" onPress={() => router.push("/addresses/new")} />
  );

  return (
    <Screen header={<Header title="My Addresses" back />} footer={footer}>
      <ErrorText message={error} />
      {loading && addresses.length === 0 ? <LoadingState message="Loading addresses…" /> : null}
      {!loading && addresses.length === 0 ? (
        <Text style={styles.empty}>You have not saved an address yet.</Text>
      ) : null}
      <View>
        {addresses.map((a) => (
          <View key={a.id} style={styles.row}>
            <Ionicons name="location-outline" size={24} color={colors.primary} />
            <View style={styles.text}>
              <Text style={styles.name}>{a.recipientName}</Text>
              <Text style={styles.line}>
                {[a.line1, a.line2, a.landmark].filter(Boolean).join(", ")}
              </Text>
              <Text style={styles.line}>
                {a.city}, {a.state} {a.pincode}
              </Text>
              <Text style={styles.phone}>{formatIndianPhone(a.phone)}</Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 16, color: colors.muted, textAlign: "center", marginTop: 24 },
  row: {
    flexDirection: "row",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: "700", color: colors.text },
  line: { fontSize: 15, color: colors.text },
  phone: { fontSize: 14, color: colors.muted },
});
