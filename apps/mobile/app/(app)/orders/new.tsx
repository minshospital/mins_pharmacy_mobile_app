import { useCallback, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useAddresses, type SavedAddress } from "../../../src/hooks/useAddresses";
import { useCreateOrder, type Photo } from "../../../src/hooks/useCreateOrder";
import { Button } from "../../../src/ui/Button";
import { ErrorText } from "../../../src/ui/ErrorText";
import { Header } from "../../../src/ui/Header";
import { Screen } from "../../../src/ui/Screen";
import { colors, radius } from "../../../src/ui/theme";

export default function NewOrderScreen() {
  const router = useRouter();
  const { addresses, refresh: refreshAddresses } = useAddresses();
  const { submit, busy, progress, error } = useCreateOrder();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [addressId, setAddressId] = useState<string | null>(null);
  const selectedId = addressId ?? addresses[0]?.id ?? null;

  // Pick up an address added on the next screen when the customer comes back.
  useFocusEffect(
    useCallback(() => {
      void refreshAddresses();
    }, [refreshAddresses]),
  );

  function addAssets(result: ImagePicker.ImagePickerResult) {
    if (result.canceled) return;
    setPhotos((current) => [
      ...current,
      ...result.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height })),
    ]);
  }

  function removePhoto(uri: string) {
    setPhotos((current) => current.filter((p) => p.uri !== uri));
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
    if (!selectedId) {
      Alert.alert("Address needed", "Add a delivery address first.");
      return;
    }
    const orderId = await submit(selectedId, photos);
    if (orderId) router.replace({ pathname: "/orders/submitted", params: { id: orderId } });
  }

  const footer = (
    <>
      {progress ? <UploadProgress done={progress.done} total={progress.total} /> : null}
      <ErrorText message={error} />
      <Button
        label={busy ? "Submitting…" : "Submit Prescription"}
        busy={busy && !progress}
        disabled={busy}
        onPress={() => void onSubmit()}
      />
    </>
  );

  return (
    <Screen header={<Header title="New Order" back />} footer={footer}>
      <Text style={styles.section}>Prescription Photos</Text>
      <View style={styles.photos}>
        {photos.map((photo) => (
          <View key={photo.uri} style={styles.thumbWrap}>
            <Image source={{ uri: photo.uri }} style={styles.thumb} />
            {busy ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                onPress={() => removePhoto(photo.uri)}
                hitSlop={10}
                style={styles.remove}
              >
                <Ionicons name="close" size={16} color={colors.white} />
              </Pressable>
            )}
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          onPress={() => void chooseFromGallery()}
          disabled={busy}
          style={[styles.thumb, styles.addMore]}
        >
          <Ionicons name="camera-outline" size={28} color={colors.muted} />
          <Text style={styles.addMoreText}>{photos.length ? "Add More" : "Add Photo"}</Text>
        </Pressable>
      </View>
      <Button label="Take Photo" icon="camera" disabled={busy} onPress={() => void takePhoto()} />
      <Button
        label="Choose from Gallery"
        icon="image-outline"
        variant="outline"
        disabled={busy}
        onPress={() => void chooseFromGallery()}
      />

      <Text style={styles.section}>Delivery Address</Text>
      <View>
        {addresses.map((address) => (
          <AddressOption
            key={address.id}
            address={address}
            selected={selectedId === address.id}
            onSelect={() => setAddressId(address.id)}
          />
        ))}
      </View>
      <Pressable onPress={() => router.push("/addresses/new")} style={styles.addAddress}>
        <Text style={styles.link}>+ Add an address</Text>
      </Pressable>
    </Screen>
  );
}

function AddressOption(props: { address: SavedAddress; selected: boolean; onSelect: () => void }) {
  const { address } = props;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: props.selected }}
      onPress={props.onSelect}
      style={styles.address}
    >
      <Ionicons
        name={props.selected ? "radio-button-on" : "radio-button-off"}
        size={26}
        color={props.selected ? colors.primary : colors.faint}
      />
      <View style={styles.addressText}>
        <Text style={styles.addressName}>{address.recipientName}</Text>
        <Text style={styles.addressLine}>{address.line1},</Text>
        <Text style={styles.addressLine}>
          {address.city} {address.pincode}
        </Text>
      </View>
    </Pressable>
  );
}

function UploadProgress({ done, total }: { done: number; total: number }) {
  return (
    <View style={styles.progress} accessibilityRole="progressbar">
      <Text style={styles.progressText}>
        Uploading {done} of {total} photos
      </Text>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(done / Math.max(total, 1)) * 100}%` }]} />
      </View>
    </View>
  );
}

const THUMB = 88;

const styles = StyleSheet.create({
  section: { fontSize: 19, fontWeight: "700", color: colors.text },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  thumbWrap: { position: "relative" },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.md, backgroundColor: colors.page },
  remove: {
    position: "absolute",
    top: -8,
    right: -8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  addMore: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  addMoreText: { fontSize: 12, color: colors.muted },
  address: {
    flexDirection: "row",
    gap: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  addressText: { flex: 1 },
  addressName: { fontSize: 16, fontWeight: "700", color: colors.text },
  addressLine: { fontSize: 15, color: colors.text },
  addAddress: { minHeight: 44, justifyContent: "center", alignItems: "center" },
  link: { color: colors.info, fontSize: 16, fontWeight: "600" },
  progress: { gap: 6 },
  progressText: { fontSize: 14, color: colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.mint, overflow: "hidden" },
  fill: { height: 6, backgroundColor: colors.primaryLight },
});
