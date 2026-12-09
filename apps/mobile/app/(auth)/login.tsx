import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuthActions } from "../../src/hooks/useAuthActions";
import { Wordmark } from "../../src/ui/art/brand";
import { MedicineHero } from "../../src/ui/art/illustrations";
import { Button } from "../../src/ui/Button";
import { ErrorText } from "../../src/ui/ErrorText";
import { LicenceFooter } from "../../src/ui/LicenceFooter";
import { Screen } from "../../src/ui/Screen";
import { TextField } from "../../src/ui/TextField";
import { colors } from "../../src/ui/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { busy, error, signIn } = useAuthActions();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function submit() {
    const result = await signIn({ email, password });
    if (!result.ok && result.needsVerification) {
      router.push({
        pathname: "/verify",
        params: { email: email.trim().toLowerCase(), resend: "1" },
      });
    }
  }

  return (
    <Screen waves footer={<LicenceFooter />}>
      <View style={styles.brand}>
        <Wordmark size="lg" showTagline />
        <MedicineHero width={200} />
      </View>
      <View style={styles.heading}>
        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>Log in to continue</Text>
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
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
      />
      <Button label="Log in" busy={busy} onPress={() => void submit()} />
      <ErrorText message={error} />
      <Pressable onPress={() => router.push("/forgot")} hitSlop={8} style={styles.linkButton}>
        <Text style={styles.link}>Forgot password?</Text>
      </Pressable>
      <Pressable onPress={() => router.push("/signup")} hitSlop={8} style={styles.linkButton}>
        <Text style={styles.link}>New here? Create an account</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", gap: 16, marginTop: 8 },
  heading: { alignItems: "center", gap: 4 },
  title: { fontSize: 24, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 16, color: colors.muted },
  linkButton: { minHeight: 44, justifyContent: "center" },
  link: { textAlign: "center", color: colors.primary, fontSize: 16, fontWeight: "600" },
});
