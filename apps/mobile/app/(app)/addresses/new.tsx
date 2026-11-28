import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useAddresses } from "../../src/hooks/useAddresses";
import { toE164 } from "../../src/lib/phone";

const EMPTY = {
  recipientName: "",
  phone: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
};

type Field = keyof typeof EMPTY;

const LABELS: Record<Field, string> = {
  recipientName: "Name",
  phone: "Mobile number",
  line1: "House, street",
  line2: "Area (optional)",
  landmark: "Landmark (optional)",
  city: "City",
  state: "State",
  pincode: "Pincode",
};

export default function AddressesScreen() {
  const router = useRouter();
  const { error, addAddress } = useAddresses();
  const [form, setForm] = useState(EMPTY);

  async function onSave() {
    const saved = await addAddress({
      ...form,
      phone: toE164(form.phone) ?? form.phone,
      line2: form.line2 || undefined,
      landmark: form.landmark || undefined,
    });
    if (saved) router.back();
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
      {(Object.keys(EMPTY) as Field[]).map((field) => (
        <TextInput
          key={field}
          placeholder={LABELS[field]}
          value={form[field]}
          onChangeText={(text) => setForm((f) => ({ ...f, [field]: text }))}
          keyboardType={field === "phone" || field === "pincode" ? "number-pad" : "default"}
          style={{ borderWidth: 1, borderColor: "#ccc", borderRadius: 6, padding: 10 }}
        />
      ))}
      {error ? <Text style={{ color: "#b00020" }}>{error}</Text> : null}
      <Pressable
        onPress={() => void onSave()}
        style={{ backgroundColor: "#0a7d4f", padding: 14, borderRadius: 8 }}
      >
        <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>Save address</Text>
      </Pressable>
    </ScrollView>
  );
}
