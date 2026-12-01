import { useState, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import type { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAddresses } from "../../../src/hooks/useAddresses";
import { toE164 } from "../../../src/lib/phone";
import { Button } from "../../../src/ui/Button";
import { ErrorText } from "../../../src/ui/ErrorText";
import { FormRow } from "../../../src/ui/FormRow";
import { Header } from "../../../src/ui/Header";
import { Screen } from "../../../src/ui/Screen";
import { colors } from "../../../src/ui/theme";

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

const FIELDS: Record<
  Field,
  { label: string; icon: ComponentProps<typeof Ionicons>["name"]; placeholder: string }
> = {
  recipientName: { label: "Name", icon: "person", placeholder: "Full name" },
  phone: { label: "Mobile Number", icon: "phone-portrait-outline", placeholder: "98765 43210" },
  line1: { label: "House, Street", icon: "home-outline", placeholder: "123 Main Street" },
  line2: { label: "Area (Optional)", icon: "people-outline", placeholder: "Area" },
  landmark: { label: "Landmark (Optional)", icon: "location-outline", placeholder: "Near …" },
  city: { label: "City", icon: "business-outline", placeholder: "City" },
  state: { label: "State", icon: "map-outline", placeholder: "State" },
  pincode: { label: "Pincode", icon: "navigate-circle-outline", placeholder: "560001" },
};

const NUMERIC: Partial<Record<Field, number>> = { phone: 14, pincode: 6 };

export default function AddAddressScreen() {
  const router = useRouter();
  const { error, addAddress } = useAddresses();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  async function onSave() {
    setSaving(true);
    const saved = await addAddress({
      ...form,
      phone: toE164(form.phone) ?? form.phone,
      line2: form.line2 || undefined,
      landmark: form.landmark || undefined,
    });
    setSaving(false);
    if (saved) router.back();
  }

  const footer = (
    <>
      <ErrorText message={error} />
      <Button label="Save Address" busy={saving} onPress={() => void onSave()} />
    </>
  );

  return (
    <Screen header={<Header title="Add Address" back />} footer={footer}>
      <View style={styles.table}>
        {(Object.keys(EMPTY) as Field[]).map((field) => (
          <FormRow
            key={field}
            icon={FIELDS[field].icon}
            label={FIELDS[field].label}
            placeholder={FIELDS[field].placeholder}
            value={form[field]}
            onChangeText={(text) => setForm((f) => ({ ...f, [field]: text }))}
            keyboardType={NUMERIC[field] ? "number-pad" : "default"}
            maxLength={NUMERIC[field]}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  table: { borderTopWidth: 1, borderTopColor: colors.border },
});
