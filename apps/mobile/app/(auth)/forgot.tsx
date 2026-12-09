import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuthActions } from "../../src/hooks/useAuthActions";
import { ShieldLock } from "../../src/ui/art/illustrations";
import { Button } from "../../src/ui/Button";
import { ErrorText } from "../../src/ui/ErrorText";
import { Header } from "../../src/ui/Header";
import { LicenceFooter } from "../../src/ui/LicenceFooter";
import { OtpInput } from "../../src/ui/OtpInput";
import { ResendTimer } from "../../src/ui/ResendTimer";
import { Screen } from "../../src/ui/Screen";
import { TextField } from "../../src/ui/TextField";
import { colors } from "../../src/ui/theme";

type Step = "email" | "code";

export default function ForgotPasswordScreen() {
  const { busy, error, requestReset, confirmReset } = useAuthActions();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function sendCode() {
    const result = await requestReset(email);
    if (result.ok) setStep("code");
  }

  async function resendCode(): Promise<boolean> {
    const result = await requestReset(email);
    return result.ok;
  }

  if (step === "email") {
    return (
      <Screen header={<Header logo back />} footer={<LicenceFooter />}>
        <View style={styles.heading}>
          <Text style={styles.title}>Forgot your password?</Text>
          <Text style={styles.subtitle}>Enter your email and we will send you a code</Text>
        </View>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />
        <Button label="Send code" busy={busy} onPress={() => void sendCode()} />
        <ErrorText message={error} />
      </Screen>
    );
  }

  return (
    <Screen header={<Header logo back={() => setStep("email")} />} footer={<LicenceFooter />}>
      <View style={styles.heading}>
        <ShieldLock size={120} />
        <Text style={styles.title}>Choose a new password</Text>
        <Text style={styles.subtitle}>
          If an account exists for {email.trim().toLowerCase()}, a code is on its way
        </Text>
      </View>
      <OtpInput value={code} onChange={setCode} onComplete={() => undefined} />
      <ResendTimer busy={busy} onResend={resendCode} />
      <TextField
        label="New password"
        value={newPassword}
        onChangeText={setNewPassword}
        secure
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters with an uppercase letter, a lowercase letter and a digit."
      />
      <Button
        label="Reset password"
        busy={busy}
        onPress={() => void confirmReset({ email: email.trim().toLowerCase(), code, newPassword })}
      />
      <ErrorText message={error} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { alignItems: "center", gap: 8 },
  title: { fontSize: 24, fontWeight: "700", color: colors.text, textAlign: "center" },
  subtitle: { fontSize: 16, color: colors.muted, textAlign: "center" },
});
