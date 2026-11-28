import type { ReactElement, ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { WaveBackground } from "./art/WaveBackground";
import { colors, space } from "./theme";

type ScreenProps = {
  children: ReactNode;
  header?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  waves?: boolean;
  centered?: boolean;
  edges?: Edge[];
  refreshControl?: ReactElement<RefreshControlProps>;
};

export function Screen({
  children,
  header,
  footer,
  scroll = true,
  waves = false,
  centered = false,
  edges = ["top", "bottom"],
  refreshControl,
}: ScreenProps) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, centered && styles.centered]}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.fill, centered && styles.centered]}>{children}</View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {waves ? <WaveBackground /> : null}
      {header}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {body}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  fill: { flex: 1 },
  content: { flexGrow: 1, padding: space.lg, gap: space.lg },
  centered: { justifyContent: "center" },
  footer: {
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
    paddingTop: space.sm,
    gap: space.sm,
  },
});
