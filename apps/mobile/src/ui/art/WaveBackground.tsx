import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "../theme";

// Decorative soft waves along the bottom of a screen. Sits behind content and ignores touches.
export function WaveBackground({ height = 180 }: { height?: number }) {
  return (
    <View pointerEvents="none" style={[styles.wrap, { height }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 180" preserveAspectRatio="none">
        <Path
          d="M0 70 C80 30 160 110 250 70 C320 40 370 60 400 50 L400 180 L0 180 Z"
          fill={colors.mint}
        />
        <Path
          d="M0 120 C90 90 170 150 260 115 C330 90 370 110 400 100 L400 180 L0 180 Z"
          fill={colors.mintStrong}
          opacity={0.7}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
