"use server";

import { AssignRiderInputSchema, deliveryErrorMessage } from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";

export interface FulfilmentActionState {
  error?: string;
  notice?: string;
}

const OrderIdSchema = z.string().uuid();

function refresh(orderId: string): void {
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/fulfilment");
  revalidatePath("/rider");
}

// Each RPC re-checks the role and order state; these checks only give an early, clear answer.
export async function startPackingAction(
  _prev: FulfilmentActionState,
  formData: FormData,
): Promise<FulfilmentActionState> {
  const { supabase } = await requireStaff(["pharmacist", "packer"]);
  const orderId = OrderIdSchema.safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: "That order could not be found." };

  const { error } = await supabase.rpc("start_packing", { p_order_id: orderId.data });
  if (error) {
    logServerError("start_packing", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  refresh(orderId.data);
  return { notice: "Packing started." };
}

export async function assignRiderAction(
  _prev: FulfilmentActionState,
  formData: FormData,
): Promise<FulfilmentActionState> {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const input = AssignRiderInputSchema.safeParse({
    orderId: formData.get("orderId"),
    riderId: formData.get("riderId"),
  });
  if (!input.success) return { error: "Choose a rider." };

  const { error } = await supabase.rpc("assign_rider", {
    p_order_id: input.data.orderId,
    p_rider_id: input.data.riderId,
  });
  if (error) {
    logServerError("assign_rider", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  refresh(input.data.orderId);
  return { notice: "Rider assigned." };
}

export async function dispatchAction(
  _prev: FulfilmentActionState,
  formData: FormData,
): Promise<FulfilmentActionState> {
  const { supabase } = await requireStaff(["pharmacist", "packer", "rider", "admin"]);
  const orderId = OrderIdSchema.safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: "That order could not be found." };

  const { error } = await supabase.rpc("dispatch_order", { p_order_id: orderId.data });
  if (error) {
    logServerError("dispatch_order", error.message);
    return { error: deliveryErrorMessage(error.message) };
  }
  refresh(orderId.data);
  return { notice: "Out for delivery. The customer has their delivery code." };
}
