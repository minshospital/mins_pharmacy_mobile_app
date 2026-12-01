import { useCallback, useEffect, useState } from "react";
import { AddressSchema, type Address } from "@minshospital/shared/schemas";
import { supabase } from "../lib/supabase";
import { checkPincode } from "../lib/pincode";

export type SavedAddress = Address & { id: string };

type AddressRow = {
  id: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
};

function fromRow(row: AddressRow): SavedAddress {
  return {
    id: row.id,
    recipientName: row.recipient_name,
    phone: row.phone,
    line1: row.line1,
    line2: row.line2 ?? undefined,
    landmark: row.landmark ?? undefined,
    city: row.city,
    state: row.state,
    pincode: row.pincode,
  };
}

async function loadDeliveryArea(): Promise<unknown> {
  const { data } = await supabase
    .from("settings")
    .select("value")
    .eq("key", "delivery_pincodes")
    .maybeSingle();
  return data?.value;
}

export function useAddresses() {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("addresses")
      .select("id, recipient_name, phone, line1, line2, landmark, city, state, pincode")
      .order("created_at", { ascending: false });
    if (err) setError("We could not load your addresses. Please try again.");
    else setAddresses((data as AddressRow[]).map(fromRow));
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function addAddress(input: unknown): Promise<boolean> {
    setError(null);
    const parsed = AddressSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the address.");
      return false;
    }
    const check = checkPincode(parsed.data.pincode, await loadDeliveryArea());
    if (check.status === "not_serviceable") {
      setError("Sorry, we do not deliver to this pincode yet.");
      return false;
    }
    if (check.status === "unconfigured") {
      setError("Delivery areas are not set up yet. Please try again later.");
      return false;
    }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) {
      setError("Please log in again.");
      return false;
    }
    const a = parsed.data;
    const { error: err } = await supabase.from("addresses").insert({
      customer_id: auth.user.id,
      recipient_name: a.recipientName,
      phone: a.phone,
      line1: a.line1,
      line2: a.line2 ?? null,
      landmark: a.landmark ?? null,
      city: a.city,
      state: a.state,
      pincode: a.pincode,
    });
    if (err) {
      setError("We could not save the address. Please try again.");
      return false;
    }
    await refresh();
    return true;
  }

  return { addresses, loading, error, addAddress, refresh };
}
