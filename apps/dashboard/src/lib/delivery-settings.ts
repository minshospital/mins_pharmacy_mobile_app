import { PincodeSchema, type DeliverySettings } from "@minshospital/shared";
import { z } from "zod";

export const DELIVERY_SETTING_KEYS = {
  pincodes: "delivery_pincodes",
  deliveryFeePaise: "delivery_fee_paise",
  minOrderPaise: "min_order_paise",
} as const;

const PaiseValue = z.number().int().nonnegative();

// Missing or malformed rows fall back to "not set" so a bad value never breaks a page.
export function parseDeliverySettings(
  rows: readonly { key: string; value: unknown }[],
): DeliverySettings {
  const value = (key: string) => rows.find((row) => row.key === key)?.value;
  const pincodes = z.array(PincodeSchema).safeParse(value(DELIVERY_SETTING_KEYS.pincodes));
  const fee = PaiseValue.safeParse(value(DELIVERY_SETTING_KEYS.deliveryFeePaise));
  const minOrder = PaiseValue.safeParse(value(DELIVERY_SETTING_KEYS.minOrderPaise));
  return {
    pincodes: pincodes.success ? pincodes.data : [],
    deliveryFeePaise: fee.success ? fee.data : 0,
    minOrderPaise: minOrder.success ? minOrder.data : 0,
  };
}

// Shown in the settings form: whole rupees without decimals, otherwise two places.
export function paiseToRupeeInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
