import { useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View } from "react-native";
import { Link, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useAddresses } from "../../../src/hooks/useAddresses";
import { useCreateOrder, type Photo } from "../../../src/hooks/useCreateOrder";

export default function NewOrderScreen() {
  const router = useRouter();
  const { addresses } = useAddresses();
  const { submit, busy, progress, error } = useCreateOrder();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);

  function addAssets(result: ImagePicker.ImagePickerResult) {
    if (result.canceled) return;
    setPhotos((current) => [
      ...current,
      ...result.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height })),
    ]);
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera needed", "Allow camera access to photograph your prescription.");
      return;
    }
    addAssets(await ImagePicker.launchCameraAsync({ quality: 1 }));
  }

  async function chooseFromGallery() {
    addAssets(
      await ImagePicker.launchImageLibraryAsync({ allowsMultipleSelection: true, quality: 1 }),
    );
  }

  async function onSubmit() {
    const chosen = addressId ?? addresses[0]?.id;
    if (!chosen) {
      Alert.alert("Address needed", "Add a delivery address first.");
      return;
    }
    const orderId = await submit(chosen, photos);
    if (orderId) router.replace("/");
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ fontWeight: "600" }}>Prescription photos</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {photos.map((photo) => (
          <Image
            key={photo.uri}
            source={{ uri: photo.uri }}
            style={{ width: 90, height: 120, borderRadius: 6 }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => void takePhoto()} disabled={busy}>
          <Text>Take photo</Text>
        </Pressable>
        <Pressable onPress={() => void chooseFromGallery()} disabled={busy}>
          <Text>Choose from gallery</Text>
        </Pressable>
      </View>

      <Text style={{ fontWeight: "600" }}>Delivery address</Text>
      {addresses.map((a) => {
        const selected = (addressId ?? addresses[0]?.id) === a.id;
        return (
          <Pressable key={a.id} onPress={() => setAddressId(a.id)}>
            <Text style={{ fontWeight: selected ? "700" : "400" }}>
              {selected ? "● " : "○ "}
              {a.recipientName}, {a.line1}, {a.city} {a.pincode}
            </Text>
          </Pressable>
        );
      })}
      <Link href="/addresses">Add an address</Link>

      {progress ? (
        <Text>
          Uploading {progress.done} of {progress.total} photos
        </Text>
      ) : null}
      {error ? <Text style={{ color: "#b00020" }}>{error}</Text> : null}
      <Pressable
        onPress={() => void onSubmit()}
        disabled={busy}
        style={{
          backgroundColor: "#0a7d4f",
          padding: 14,
          borderRadius: 8,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text style={{ color: "white", textAlign: "center", fontWeight: "600" }}>
          {busy ? "Submitting..." : "Submit prescription"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
