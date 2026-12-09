import { Alert, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAccount } from "../../../src/hooks/useAccount";
import { ErrorText } from "../../../src/ui/ErrorText";
import { Header } from "../../../src/ui/Header";
import { ListRow } from "../../../src/ui/ListRow";
import { Screen } from "../../../src/ui/Screen";
import { colors } from "../../../src/ui/theme";

export default function AccountScreen() {
  const router = useRouter();
  const { account, error, signingOut, deleting, signOut, deleteAccount } = useAccount();

  function confirmDelete() {
    Alert.alert(
      "Delete your account?",
      "Your name, email, addresses and prescription photos will be removed. Past orders and invoices are kept for the pharmacy's legal records but are no longer linked to you. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => void deleteAccount() },
      ],
    );
  }

  return (
    <Screen header={<Header title="Account" />} edges={["top"]}>
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={40} color={colors.primary} />
        </View>
        <View style={styles.profileText}>
          <Text style={styles.name}>{account.name ?? "Welcome"}</Text>
          {account.email ? <Text style={styles.email}>{account.email}</Text> : null}
        </View>
      </View>
      <View>
        <ListRow icon="location" label="My Addresses" onPress={() => router.push("/addresses")} />
        <ListRow icon="receipt-outline" label="Order History" onPress={() => router.push("/")} />
        <ListRow icon="information-circle" label="About Us" onPress={() => router.push("/about")} />
        <ListRow icon="help-circle" label="Help & Support" onPress={() => router.push("/help")} />
        <ListRow
          icon="log-out-outline"
          label={signingOut ? "Logging out…" : "Logout"}
          danger
          onPress={() => void signOut()}
        />
        <ListRow
          icon="trash-outline"
          label={deleting ? "Deleting account…" : "Delete account"}
          danger
          onPress={confirmDelete}
        />
      </View>
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
  },
  profileText: { flex: 1, gap: 2 },
  name: { fontSize: 22, fontWeight: "700", color: colors.text },
  email: { fontSize: 16, color: colors.muted },
});
