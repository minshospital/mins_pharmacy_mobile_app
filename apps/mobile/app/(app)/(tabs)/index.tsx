import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { Link } from "expo-router";
import { useOrders } from "../../src/hooks/useOrders";

export default function OrdersScreen() {
  const { orders, loading, error, refresh } = useOrders();

  return (
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      <Link href="/orders/new" asChild>
        <Pressable style={{ backgroundColor: "#0a7d4f", padding: 14, borderRadius: 8 }}>
          <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>
            Upload a prescription
          </Text>
        </Pressable>
      </Link>
      {error ? <Text style={{ color: "#b00020" }}>{error}</Text> : null}
      <FlatList
        data={orders}
        keyExtractor={(order) => order.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
        ListEmptyComponent={loading ? undefined : <Text>You have no orders yet.</Text>}
        renderItem={({ item }) => (
          <Link href={{ pathname: "/orders/[id]", params: { id: item.id } }} asChild>
            <Pressable style={{ paddingVertical: 10 }}>
              <Text style={{ fontWeight: "600" }}>{item.status.replace(/_/g, " ")}</Text>
              <Text>
                {new Date(item.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              </Text>
            </Pressable>
          </Link>
        )}
      />
    </View>
  );
}
