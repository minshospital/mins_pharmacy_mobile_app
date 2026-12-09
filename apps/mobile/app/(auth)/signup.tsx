import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAuthActions } from "../../src/hooks/useAuthActions";
import { Button } from "../../src/ui/Button";
import { ErrorText } from "../../src/ui/ErrorText";
import { Header } from "../../src/ui/Header";
import { LicenceFooter } from "../../src/ui/LicenceFooter";
import { Screen } from "../../src/ui/Screen";
import { TextField } from "../../src/ui/TextField";
import { colors } from "../../src/ui/theme";

export default function SignUpScreen() {
  const router = useRouter();
  const { busy, error, signUp } = useAuthActions();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function submit() {
    const result = await signUp({ fullName, email, password });
    if (result.ok) {
      router.replace({ pathname: "/verify", params: { email: email.trim().toLowerCase() } });
    }
  }

  return (
    <Screen header={<Header logo back />} footer={<LicenceFooter />}>
      <View style={styles.heading}>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>We will email you a code to confirm your address</Text>
      </View>
      <TextField
        label="Full name"
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
      />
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
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters with an uppercase letter, a lowercase letter and a digit."
      />
      <Button label="Create account" busy={busy} onPress={() => void submit()} />
      <ErrorText message={error} />
      <Pressable onPress={() => router.replace("/login")} hitSlop={8} style={styles.linkButton}>
        <Text style={styles.link}>Already have an account? Log in</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { alignItems: "center", gap: 4 },
  title: { fontSize: 24, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 16, color: colors.muted, textAlign: "center" },
  linkButton: { minHeight: 44, justifyContent: "center" },
  link: { textAlign: "center", color: colors.primary, fontSize: 16, fontWeight: "600" },
});
