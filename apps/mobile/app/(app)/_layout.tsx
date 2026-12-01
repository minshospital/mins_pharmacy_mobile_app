import { Stack } from "expo-router";
import { colors } from "../../src/ui/theme";

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}
    />
  );
}
