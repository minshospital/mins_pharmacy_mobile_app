import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useOtpLogin } from "../../src/hooks/useOtpLogin";

export default function LoginScreen() {
  const { step, busy, error, requestCode, verifyCode, changeNumber } = useOtpLogin();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Mins Hospital Pharmacy</Text>
      {step === "phone" ? (
        <>
          <Text style={styles.label}>Mobile number</Text>
          <TextInput
            style={styles.input}
            keyboardType="phone-pad"
            placeholder="98765 43210"
            value={phone}
            onChangeText={setPhone}
            maxLength={14}
          />
          <Button label="Send code" busy={busy} onPress={() => requestCode(phone)} />
        </>
      ) : (
        <>
          <Text style={styles.label}>Enter the 6 digit code sent by SMS</Text>
          <TextInput
            style={styles.input}
            keyboardType="number-pad"
            value={code}
            onChangeText={setCode}
            maxLength={6}
          />
          <Button label="Verify" busy={busy} onPress={() => verifyCode(code)} />
          <Pressable onPress={changeNumber}>
            <Text style={styles.link}>Use a different number</Text>
          </Pressable>
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Button(props: { label: string; busy: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={props.onPress} disabled={props.busy}>
      {props.busy ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.buttonText}>{props.label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 16 },
  label: { fontSize: 14, color: "#444" },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, fontSize: 18 },
  button: { backgroundColor: "#0b6e4f", borderRadius: 8, padding: 14, alignItems: "center" },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  link: { color: "#0b6e4f", textAlign: "center", marginTop: 8 },
  error: { color: "#b00020" },
});
