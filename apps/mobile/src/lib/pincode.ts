import { z } from "zod";
import { PincodeSchema } from "@minshospital/shared/schemas";

const PincodeListSchema = z.array(PincodeSchema);

export type PincodeCheck =
  | { status: "serviceable" }
  | { status: "not_serviceable" }
  | { status: "invalid" }
  | { status: "unconfigured" };

// `setting` is the raw `delivery_pincodes` settings value; the delivery area may not be configured yet.
export function checkPincode(pincode: string, setting: unknown): PincodeCheck {
  if (!PincodeSchema.safeParse(pincode).success) return { status: "invalid" };
  const list = PincodeListSchema.safeParse(setting);
  if (!list.success || list.data.length === 0) return { status: "unconfigured" };
  return list.data.includes(pincode) ? { status: "serviceable" } : { status: "not_serviceable" };
}
