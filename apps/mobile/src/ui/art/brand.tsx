import { StyleSheet, Text, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { colors, PHARMACY_INFO } from "../theme";

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Rect x="4" y="17" width="30" height="14" rx="3" fill={colors.primary} />
      <Rect x="12" y="9" width="14" height="30" rx="3" fill={colors.primary} />
      <Rect x="16.5" y="21.5" width="5" height="5" rx="1" fill={colors.white} />
      <Path d="M27 15 C27 6 35 2 45 3 C45 13 39 19 30 18 Z" fill={colors.primaryLight} />
      <Path d="M29 17 C33 12 37 9 42 6" stroke={colors.white} strokeWidth="1.6" fill="none" />
    </Svg>
  );
}

type WordmarkProps = { size?: "sm" | "lg"; showTagline?: boolean };

export function Wordmark({ size = "sm", showTagline = false }: WordmarkProps) {
  const large = size === "lg";
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <LogoMark size={large ? 48 : 30} />
        <View>
          <Text style={[styles.name, large && styles.nameLarge]}>Mins Hospital</Text>
          <Text style={[styles.sub, large && styles.subLarge]}>Pharmacy</Text>
        </View>
      </View>
      {showTagline ? <Text style={styles.tagline}>{PHARMACY_INFO.tagline}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  name: { color: colors.primary, fontSize: 13, fontWeight: "700", lineHeight: 15 },
  nameLarge: { fontSize: 20, lineHeight: 23 },
  sub: { color: colors.primaryDark, fontSize: 13, fontWeight: "700", lineHeight: 15 },
  subLarge: { fontSize: 20, lineHeight: 23, color: colors.text },
  tagline: { color: colors.muted, fontSize: 13 },
});
