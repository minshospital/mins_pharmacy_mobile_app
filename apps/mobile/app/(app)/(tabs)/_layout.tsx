import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UploadTabButton } from "../../../src/ui/UploadTabButton";
import { colors } from "../../../src/ui/theme";

const TAB_BAR_HEIGHT = 72;

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontSize: 13, fontWeight: "600" },
        // A fixed height replaces the default inset handling, so add the system nav bar height here.
        tabBarStyle: {
          height: TAB_BAR_HEIGHT + bottom,
          paddingTop: 6,
          paddingBottom: bottom,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Orders",
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="home" size={size} color={focused ? colors.primary : colors.muted} />
          ),
        }}
      />
      <Tabs.Screen
        name="upload"
        options={{ title: "Upload", tabBarButton: () => <UploadTabButton /> }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: "Account",
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="person" size={size} color={focused ? colors.primary : colors.muted} />
          ),
        }}
      />
    </Tabs>
  );
}
