"use server";

import {
  adminErrorMessage,
  DeliverySettingsSchema,
  parseRupees,
  splitList,
} from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { DELIVERY_SETTING_KEYS } from "@/lib/delivery-settings";
import { logServerError } from "@/lib/log";

export interface SettingsFormState {
  error?: string;
  notice?: string;
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

// Writes as the signed-in admin, so the settings_admin_write policy applies.
export async function saveDeliverySettings(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const { supabase } = await requireStaff(["admin"]);

  const deliveryFeePaise = parseRupees(text(formData, "deliveryFee"));
  const minOrderPaise = parseRupees(text(formData, "minOrder"));
  if (deliveryFeePaise === null || minOrderPaise === null) {
    return { error: "Enter amounts in rupees, for example 30 or 30.50." };
  }

  const parsed = DeliverySettingsSchema.safeParse({
    pincodes: splitList(text(formData, "pincodes")),
    deliveryFeePaise,
    minOrderPaise,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the settings and try again." };
  }
  const settings = parsed.data;
  const now = new Date().toISOString();

  const { error } = await supabase.from("settings").upsert([
    { key: DELIVERY_SETTING_KEYS.pincodes, value: settings.pincodes, updated_at: now },
    {
      key: DELIVERY_SETTING_KEYS.deliveryFeePaise,
      value: settings.deliveryFeePaise,
      updated_at: now,
    },
    { key: DELIVERY_SETTING_KEYS.minOrderPaise, value: settings.minOrderPaise, updated_at: now },
  ]);
  if (error) {
    logServerError("settings.save", error.code ?? "unknown");
    return { error: adminErrorMessage(error.code ?? "unknown") };
  }

  revalidatePath("/admin/settings");
  return { notice: "Settings saved. New proformas use the new delivery fee." };
}
