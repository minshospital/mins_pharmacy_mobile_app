import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "./theme";

const RESEND_SECONDS = 45;

export function ResendTimer(props: { busy: boolean; onResend: () => Promise<boolean> }) {
  const [seconds, setSeconds] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (seconds === 0) return;
    const timer = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function resend() {
    if (await props.onResend()) setSeconds(RESEND_SECONDS);
  }

  if (seconds > 0) {
    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");
    return (
      <Text style={styles.timer}>
        Resend code in {mm}:{ss}
      </Text>
    );
  }
  return (
    <Pressable
      onPress={() => void resend()}
      disabled={props.busy}
      hitSlop={8}
      style={styles.linkButton}
    >
      <Text style={styles.link}>Resend code</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  timer: { textAlign: "center", color: colors.info, fontSize: 15 },
  linkButton: { minHeight: 44, justifyContent: "center" },
  link: { textAlign: "center", color: colors.primary, fontSize: 16, fontWeight: "600" },
});
