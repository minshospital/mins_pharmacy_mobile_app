"use server";

import { transition, transitionErrorMessage } from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { getOrderStatus } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";

const SIGNED_URL_SECONDS = 60;

export type PrescriptionUrlResult = { ok: true; url: string } | { ok: false; message: string };

// Logs the view (as the signed-in staff member) before any URL is issued.
export async function getPrescriptionUrl(prescriptionId: string): Promise<PrescriptionUrlResult> {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const id = z.string().uuid().safeParse(prescriptionId);
  if (!id.success) return { ok: false, message: "That photo could not be found." };

  const { data: path, error } = await supabase.rpc("log_prescription_view", {
    p_prescription_id: id.data,
  });
  if (error || typeof path !== "string") {
    logServerError("log_prescription_view", error?.code ?? "no_path");
    return { ok: false, message: "You cannot open this photo." };
  }

  const { data: signed, error: signError } = await createAdminClient()
    .storage.from("prescriptions")
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (signError || !signed) {
    logServerError("sign_prescription_url", signError?.name ?? "no_url");
    return { ok: false, message: "The photo could not be loaded. Please try again." };
  }
  return { ok: true, url: signed.signedUrl };
}

const ReviewSchema = z
  .object({
    orderId: z.string().uuid(),
    to: z.enum(["under_review", "rejected", "needs_clarification"]),
    reason: z.string().trim().max(500).optional(),
  })
  .transform(({ reason, ...rest }) => (reason ? { ...rest, reason } : rest));

export interface ReviewState {
  error?: string;
  done?: boolean;
}

export async function reviewOrder(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const { supabase, userId } = await requireStaff(["pharmacist"]);
  const parsed = ReviewSchema.safeParse({
    orderId: formData.get("orderId"),
    to: formData.get("to"),
    reason: formData.get("reason") ?? undefined,
  });
  if (!parsed.success) return { error: "That action is not valid." };
  const input = parsed.data;

  const from = await getOrderStatus(supabase, input.orderId);
  if (!from) return { error: transitionErrorMessage("order_not_found") };

  // Same rules as the database; this gives a clear message before the round trip.
  const check = transition({
    orderId: input.orderId,
    from,
    to: input.to,
    actor: { id: userId, role: "pharmacist" },
    at: new Date(),
    ...("reason" in input ? { reason: input.reason } : {}),
  });
  if (!check.ok) return { error: transitionErrorMessage(check.error.code) };

  const { error } = await supabase.rpc("transition_order", {
    p_order_id: input.orderId,
    p_to: input.to,
    p_reason: "reason" in input ? input.reason : null,
  });
  if (error) {
    logServerError("transition_order", error.message);
    return { error: transitionErrorMessage(error.message) };
  }

  revalidatePath(`/orders/${input.orderId}`);
  revalidatePath("/queue");
  return { done: true };
}

const CancelSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(1, "Please give a reason.").max(500),
});

// cancel_order goes through transition_order, so the role and state rules are the database's.
export async function cancelOrder(_prev: ReviewState, formData: FormData): Promise<ReviewState> {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const parsed = CancelSchema.safeParse({
    orderId: formData.get("orderId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "That action is not valid." };
  }

  const { error } = await supabase.rpc("cancel_order", {
    p_order_id: parsed.data.orderId,
    p_reason: parsed.data.reason,
  });
  if (error) {
    logServerError("cancel_order", error.message);
    return { error: transitionErrorMessage(error.message) };
  }

  revalidatePath(`/orders/${parsed.data.orderId}`);
  revalidatePath("/queue");
  revalidatePath("/overview");
  return { done: true };
}
