"use server";

import { CodHandoverInputSchema, deliveryErrorMessage, formatRupees } from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";

export interface HandoverState {
  error?: string;
  notice?: string;
}

export async function recordHandoverAction(
  _prev: HandoverState,
  formData: FormData,
): Promise<HandoverState> {
  const { supabase } = await requireStaff(["admin"]);
  const input = CodHandoverInputSchema.safeParse({
    riderId: formData.get("riderId"),
    day: formData.get("day"),
  });
  if (!input.success) return { error: "That row could not be recorded." };

  const { data, error } = await supabase.rpc("record_cod_handover", {
    p_rider_id: input.data.riderId,
    p_day: input.data.day,
  });
  if (error) {
    logServerError("record_cod_handover", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  revalidatePath("/admin/cod");
  const amount = z.coerce.number().int().nonnegative().safeParse(data);
  return {
    notice: amount.success ? `Recorded ${formatRupees(amount.data)} handed in.` : "Recorded.",
  };
}
