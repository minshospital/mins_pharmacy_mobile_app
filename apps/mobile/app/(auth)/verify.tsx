import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useAuthActions } from "../../src/hooks/useAuthActions";
import { ShieldLock } from "../../src/ui/art/illustrations";
import { Button } from "../../src/ui/Button";
import { ErrorText } from "../../src/ui/ErrorText";
import { Header } from "../../src/ui/Header";
import { LicenceFooter } from "../../src/ui/LicenceFooter";
import { OtpInput } from "../../src/ui/OtpInput";
import { ResendTimer } from "../../src/ui/ResendTimer";
import { Screen } from "../../src/ui/Screen";
import { colors } from "../../src/ui/theme";

export default function VerifyScreen() {
  const { email = "", resend } = useLocalSearchParams<{ email?: string; resend?: string }>();
  const { busy, error, confirmSignUp, resendSignUpCode } = useAuthActions();
  const [code, setCode] = useState("");
  const sentOnOpen = useRef(false);

  // Someone who signed up earlier but never confirmed has no code in their inbox yet.
  useEffect(() => {
    if (resend !== "1" || sentOnOpen.current || !email) return;
    sentOnOpen.current = true;
    void resendSignUpCode(email);
  }, [resend, email, resendSignUpCode]);

  async function resendCode(): Promise<boolean> {
    const result = await resendSignUpCode(email);
    return result.ok;
  }

  return (
    <Screen header={<Header logo back />} footer={<LicenceFooter />}>
      <View style={styles.brand}>
        <ShieldLock size={140} />
        <Text style={styles.title}>Enter the 6 digit code</Text>
        <Text style={styles.subtitle}>We sent it to {email}</Text>
      </View>
      <OtpInput
        value={code}
        onChange={setCode}
        onComplete={(full) => void confirmSignUp(email, full)}
      />
      <ResendTimer busy={busy} onResend={resendCode} />
      <Button label="Verify" busy={busy} onPress={() => void confirmSignUp(email, code)} />
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", gap: 8, marginTop: 8 },
  title: { fontSize: 22, fontWeight: "700", color: colors.text, textAlign: "center" },
  subtitle: { fontSize: 15, color: colors.muted, textAlign: "center" },
});
