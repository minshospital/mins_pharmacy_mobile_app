import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { RxClipboard } from "./art/illustrations";
import { Button } from "./Button";
import { colors } from "./theme";

export function EmptyState(props: { onUpload: () => void }) {
  return (
    <View style={styles.wrap}>
      <RxClipboard size={190} />
      <Text style={styles.title}>You have no orders yet.</Text>
      <Text style={styles.message}>Upload a prescription to get started.</Text>
      <View style={styles.action}>
        <Button label="Upload a Prescription" onPress={props.onUpload} />
      </View>
    </View>
  );
}

export function LoadingState({ message }: { message: string }) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel={message}>
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Svg width={72} height={72} viewBox="0 0 72 72">
          <Circle cx="36" cy="36" r="30" stroke={colors.mint} strokeWidth="7" fill="none" />
          <Circle
            cx="36"
            cy="36"
            r="30"
            stroke={colors.primary}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="120 200"
            fill="none"
          />
        </Svg>
      </Animated.View>
      <Text style={styles.loading}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 32 },
  title: { fontSize: 21, fontWeight: "700", color: colors.text, textAlign: "center" },
  message: { fontSize: 16, color: colors.muted, textAlign: "center" },
  action: { alignSelf: "stretch", marginTop: 12 },
  loading: { fontSize: 17, color: colors.text, marginTop: 12 },
});
