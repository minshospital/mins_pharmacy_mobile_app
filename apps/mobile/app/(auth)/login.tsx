import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useOtpLogin } from "../../src/hooks/useOtpLogin";
import { Wordmark } from "../../src/ui/art/brand";
import { MedicineHero, ShieldLock } from "../../src/ui/art/illustrations";
import { Button } from "../../src/ui/Button";
import { ErrorText } from "../../src/ui/ErrorText";
import { Header } from "../../src/ui/Header";
import { LicenceFooter } from "../../src/ui/LicenceFooter";
import { OtpInput } from "../../src/ui/OtpInput";
import { PhoneInput } from "../../src/ui/PhoneInput";
import { Screen } from "../../src/ui/Screen";
import { colors } from "../../src/ui/theme";

const RESEND_SECONDS = 45;

export default function LoginScreen() {
  const { step, busy, error, requestCode, verifyCode, resendCode, changeNumber } = useOtpLogin();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");

  function useDifferentNumber() {
    setCode("");
    changeNumber();
  }

  if (step === "phone") {
    return (
      <Screen waves footer={<LicenceFooter />}>
        <View style={styles.brand}>
          <Wordmark size="lg" showTagline />
          <MedicineHero width={250} />
        </View>
        <View style={styles.heading}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Login to continue</Text>
        </View>
        <PhoneInput value={phone} onChangeText={setPhone} />
        <Button label="Send code" busy={busy} onPress={() => void requestCode(phone)} />
        <ErrorText message={error} />
      </Screen>
    );
  }

  return (
    <Screen header={<Header logo back={useDifferentNumber} />} footer={<LicenceFooter />}>
      <View style={styles.brand}>
        <ShieldLock size={140} />
        <Text style={[styles.title, styles.center]}>Enter the 6 digit code{"\n"}sent by SMS</Text>
      </View>
      <OtpInput value={code} onChange={setCode} onComplete={(full) => void verifyCode(full)} />
      <ResendTimer busy={busy} onResend={resendCode} />
      <Button label="Verify" busy={busy} onPress={() => void verifyCode(code)} />
      <Pressable onPress={useDifferentNumber} hitSlop={8} style={styles.linkButton}>
        <Text style={styles.link}>Use a different number</Text>
      </Pressable>
      <ErrorText message={error} />
    </Screen>
  );
}

function ResendTimer(props: { busy: boolean; onResend: () => Promise<boolean> }) {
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
  brand: { alignItems: "center", gap: 16, marginTop: 8 },
  heading: { alignItems: "center", gap: 4 },
  title: { fontSize: 24, fontWeight: "700", color: colors.text },
  center: { textAlign: "center", fontSize: 21, lineHeight: 28 },
  subtitle: { fontSize: 16, color: colors.muted },
  timer: { textAlign: "center", color: colors.info, fontSize: 15 },
  linkButton: { minHeight: 44, justifyContent: "center" },
  link: { textAlign: "center", color: colors.primary, fontSize: 16, fontWeight: "600" },
});
