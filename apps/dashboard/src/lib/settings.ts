import "server-only";
import type { DeliverySettings } from "@minshospital/shared";
import type { StaffSession } from "./auth";
import { DELIVERY_SETTING_KEYS, parseDeliverySettings } from "./delivery-settings";
import { DataError } from "./orders";

type Db = StaffSession["supabase"];

export async function getDeliverySettings(db: Db): Promise<DeliverySettings> {
  const { data, error } = await db
    .from("settings")
    .select("key, value")
    .in("key", Object.values(DELIVERY_SETTING_KEYS));
  if (error) throw new DataError("settings_query_failed");
  return parseDeliverySettings(data ?? []);
}
