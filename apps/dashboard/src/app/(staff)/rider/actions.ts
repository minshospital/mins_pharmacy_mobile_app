"use server";

import {
  ConfirmDeliveryInputSchema,
  ConfirmDeliveryOutcomeSchema,
  MarkDeliveryFailedInputSchema,
  confirmOutcomeMessage,
  deliveryErrorMessage,
  parseRupees,
} from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";

export interface RiderActionState {
  error?: string;
  done?: boolean;
}

export async function confirmDeliveryAction(
  _prev: RiderActionState,
  formData: FormData,
): Promise<RiderActionState> {
  const { supabase } = await requireStaff(["rider"]);
  const cashInput = String(formData.get("cash") ?? "").trim();
  const cash = cashInput === "" ? 0 : parseRupees(cashInput);
  if (cash === null) return { error: "Enter the cash collected in rupees, for example 125.50." };

  const input = ConfirmDeliveryInputSchema.safeParse({
    orderId: formData.get("orderId"),
    code: formData.get("code"),
    codCollectedPaise: cash,
  });
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "Check the code and cash amount." };
  }

  const { data, error } = await supabase.rpc("confirm_delivery", {
    p_order_id: input.data.orderId,
    p_code: input.data.code,
    p_cod_collected_paise: input.data.codCollectedPaise,
  });
  if (error) {
    logServerError("confirm_delivery", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  const outcome = ConfirmDeliveryOutcomeSchema.safeParse(data);
  if (!outcome.success) {
    logServerError("confirm_delivery", "unexpected_outcome");
    return { error: deliveryErrorMessage("unknown") };
  }

  revalidatePath("/rider");
  revalidatePath(`/rider/${input.data.orderId}`);
  if (outcome.data !== "delivered") return { error: confirmOutcomeMessage(outcome.data) };
  return { done: true };
}

export async function markDeliveryFailedAction(
  _prev: RiderActionState,
  formData: FormData,
): Promise<RiderActionState> {
  const { supabase } = await requireStaff(["rider", "admin"]);
  const input = MarkDeliveryFailedInputSchema.safeParse({
    orderId: formData.get("orderId"),
    reason: formData.get("reason"),
  });
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Give a reason." };

  const { error } = await supabase.rpc("mark_delivery_failed", {
    p_order_id: input.data.orderId,
    p_reason: input.data.reason,
  });
  if (error) {
    logServerError("mark_delivery_failed", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  revalidatePath("/rider");
  revalidatePath(`/rider/${input.data.orderId}`);
  revalidatePath(`/orders/${input.data.orderId}`);
  return { done: true };
}
