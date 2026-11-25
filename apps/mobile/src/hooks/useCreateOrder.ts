import { useRef, useState } from "react";
import * as Crypto from "expo-crypto";
import * as ImageManipulator from "expo-image-manipulator";
import { supabase } from "../lib/supabase";
import { resizeTarget } from "../lib/image";
import { pendingPhotoIndexes, prescriptionPath } from "../lib/prescription-path";

export type Photo = { uri: string; width: number; height: number };

type Progress = { done: number; total: number };

async function compress(photo: Photo): Promise<ArrayBuffer> {
  const target = resizeTarget(photo);
  const result = await ImageManipulator.manipulateAsync(
    photo.uri,
    target ? [{ resize: target }] : [],
    { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
  );
  const response = await fetch(result.uri);
  return response.arrayBuffer();
}

export function useCreateOrder() {
  // One id per draft, so pressing submit again after a failure reuses the same order.
  const requestId = useRef(Crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function findOrCreateOrder(customerId: string, addressId: string): Promise<string | null> {
    const existing = await supabase
      .from("orders")
      .select("id")
      .eq("customer_id", customerId)
      .eq("client_request_id", requestId.current)
      .maybeSingle();
    if (existing.data) return existing.data.id;
    const created = await supabase
      .from("orders")
      .insert({
        customer_id: customerId,
        address_id: addressId,
        client_request_id: requestId.current,
      })
      .select("id")
      .single();
    return created.data?.id ?? null;
  }

  async function uploadPhoto(path: string, orderId: string, photo: Photo): Promise<boolean> {
    const body = await compress(photo);
    const upload = await supabase.storage
      .from("prescriptions")
      .upload(path, body, { contentType: "image/jpeg", upsert: true });
    if (upload.error) return false;
    const record = await supabase
      .from("prescriptions")
      .insert({ order_id: orderId, storage_path: path });
    return !record.error;
  }

  async function submit(addressId: string, photos: Photo[]): Promise<string | null> {
    if (photos.length === 0) {
      setError("Add at least one photo of your prescription.");
      return null;
    }
    setBusy(true);
    setError(null);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setBusy(false);
      setError("Please log in again.");
      return null;
    }
    const customerId = auth.user.id;
    const orderId = await findOrCreateOrder(customerId, addressId);
    if (!orderId) {
      setBusy(false);
      setError("We could not place your order. Check your connection and try again.");
      return null;
    }
    const recorded = await supabase
      .from("prescriptions")
      .select("storage_path")
      .eq("order_id", orderId);
    const paths = (recorded.data ?? []).map((row) => row.storage_path);
    const pending = pendingPhotoIndexes(photos.length, paths, customerId, orderId);
    setProgress({ done: photos.length - pending.length, total: photos.length });

    for (const index of pending) {
      const photo = photos[index];
      if (!photo) continue;
      const ok = await uploadPhoto(prescriptionPath(customerId, orderId, index), orderId, photo);
      if (!ok) {
        setBusy(false);
        setError(
          "A photo could not be uploaded. Tap submit again to retry; finished photos are kept.",
        );
        return null;
      }
      setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
    }
    requestId.current = Crypto.randomUUID();
    setBusy(false);
    setProgress(null);
    return orderId;
  }

  return { submit, busy, progress, error };
}
