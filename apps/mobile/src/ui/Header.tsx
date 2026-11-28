import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Wordmark } from "./art/brand";
import { colors, space } from "./theme";

type HeaderProps = {
  title?: string;
  logo?: boolean;
  back?: boolean | (() => void);
  left?: ReactNode;
  right?: ReactNode;
};

export function Header({ title, logo = false, back = false, left, right }: HeaderProps) {
  const router = useRouter();
  const onBack = typeof back === "function" ? back : () => router.back();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {back ? <HeaderIcon name="chevron-back" label="Go back" onPress={onBack} /> : left}
      </View>
      <View style={styles.center}>
        {logo ? <Wordmark /> : null}
        {title ? <Text style={styles.title}>{title}</Text> : null}
      </View>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

type HeaderIconProps = {
  name: ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress?: () => void;
};

export function HeaderIcon({ name, label, onPress }: HeaderIconProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={styles.iconButton}
    >
      <Ionicons name={name} size={26} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, minHeight: 60 },
  side: { width: 56, alignItems: "flex-start" },
  right: { alignItems: "flex-end" },
  center: { flex: 1, alignItems: "center" },
  title: { fontSize: 19, fontWeight: "700", color: colors.text },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
});
