import { StyleSheet, Text, View } from "react-native";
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
  const { account, error, signingOut, signOut } = useAccount();

  return (
    <Screen header={<Header title="Account" />} edges={["top"]}>
      <View style={styles.profile}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={40} color={colors.primary} />
        </View>
        <View style={styles.profileText}>
          <Text style={styles.name}>{account.name ?? "Welcome"}</Text>
          {account.phone ? <Text style={styles.phone}>{account.phone}</Text> : null}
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
  phone: { fontSize: 16, color: colors.muted },
});
