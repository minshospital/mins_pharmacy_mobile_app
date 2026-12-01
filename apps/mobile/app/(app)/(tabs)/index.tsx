import { useState } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { formatIst } from "@minshospital/shared/display";
import { useOrders, type OrderSummary } from "../../../src/hooks/useOrders";
import { RxCameraCard } from "../../../src/ui/art/illustrations";
import { ErrorText } from "../../../src/ui/ErrorText";
import { Header, HeaderIcon } from "../../../src/ui/Header";
import { Screen } from "../../../src/ui/Screen";
import { EmptyState, LoadingState } from "../../../src/ui/States";
import { StatusChip } from "../../../src/ui/StatusChip";
import { colors, radius, shadow } from "../../../src/ui/theme";

const PREVIEW_COUNT = 3;

export default function OrdersScreen() {
  const router = useRouter();
  const { orders, loading, error, refresh } = useOrders();
  const [showAll, setShowAll] = useState(false);
  const openUpload = () => router.push("/orders/new");

  const header = (
    <Header
      logo
      left={<HeaderIcon name="menu" label="Account" onPress={() => router.push("/account")} />}
    />
  );

  if (loading && orders.length === 0) {
    return (
      <Screen header={header} edges={["top"]} scroll={false} waves>
        <LoadingState message="Loading your orders…" />
      </Screen>
    );
  }

  const visible = showAll ? orders : orders.slice(0, PREVIEW_COUNT);
  return (
    <Screen
      header={header}
      edges={["top"]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void refresh()} />}
    >
      <ErrorText message={error} />
      {orders.length === 0 ? (
        <EmptyState onUpload={openUpload} />
      ) : (
        <>
          <UploadHero onPress={openUpload} />
          <View style={styles.sectionRow}>
            <Text style={styles.section}>My Orders</Text>
            {orders.length > PREVIEW_COUNT ? (
              <Pressable onPress={() => setShowAll((v) => !v)} hitSlop={12} style={styles.viewAll}>
                <Text style={styles.viewAllText}>{showAll ? "Show Less" : "View All"}</Text>
                <Ionicons
                  name={showAll ? "chevron-up" : "chevron-forward"}
                  size={16}
                  color={colors.muted}
                />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.list}>
            {visible.map((order) => (
              <OrderRow
                key={order.id}
                order={order}
                onPress={() => router.push({ pathname: "/orders/[id]", params: { id: order.id } })}
              />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

function UploadHero({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Upload a prescription"
      onPress={onPress}
      style={({ pressed }) => [styles.hero, pressed && styles.pressed]}
    >
      <View style={styles.heroText}>
        <Text style={styles.heroTitle}>Upload a{"\n"}Prescription</Text>
        <Text style={styles.heroSub}>Get your medicines{"\n"}delivered home</Text>
        <View style={styles.heroArrow}>
          <Ionicons name="arrow-forward" size={20} color={colors.primary} />
        </View>
      </View>
      <RxCameraCard size={120} />
    </Pressable>
  );
}

function OrderRow({ order, onPress }: { order: OrderSummary; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowIcon}>
        <Ionicons name="document-text-outline" size={24} color={colors.muted} />
      </View>
      <View style={styles.rowBody}>
        <StatusChip status={order.status} />
        <Text style={styles.rowDate}>{formatIst(order.createdAt)}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: 20,
    ...shadow,
  },
  pressed: { opacity: 0.85 },
  heroText: { flex: 1, gap: 8 },
  heroTitle: { color: colors.white, fontSize: 26, fontWeight: "700", lineHeight: 31 },
  heroSub: { color: colors.white, fontSize: 15, opacity: 0.92, lineHeight: 20 },
  heroArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    alignSelf: "flex-end",
  },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  section: { fontSize: 20, fontWeight: "700", color: colors.text },
  viewAll: { flexDirection: "row", alignItems: "center", gap: 2, minHeight: 44 },
  viewAllText: { fontSize: 15, color: colors.muted },
  list: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.page,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { flex: 1, gap: 6 },
  rowDate: { fontSize: 15, color: colors.text },
});
