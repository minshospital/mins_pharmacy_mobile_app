import {
  applyPaymentEvent,
  RazorpayWebhookSchema,
  verifyRazorpaySignature,
  type PaymentStore,
} from "../../../packages/shared/src/index.ts";
import { serviceClient } from "../_shared/clients.ts";
import { json, logError, requireEnv, serverError } from "../_shared/http.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // The signature covers the exact bytes Razorpay sent, so read the raw text before parsing.
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyRazorpaySignature(rawBody, signature, requireEnv("RAZORPAY_WEBHOOK_SECRET"))) {
    return json({ error: "Invalid signature" }, 401);
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid body" }, 400);
  }
  const parsed = RazorpayWebhookSchema.safeParse(parsedJson);
  if (!parsed.success) {
    // Valid signature but not a payment event we use (for example a refund). Acknowledge it.
    return json({ outcome: "ignored_event" });
  }

  const db = serviceClient();
  const store: PaymentStore = {
    async findByRazorpayOrderId(razorpayOrderId) {
      const { data, error } = await db
        .from("payments")
        .select("id, order_id, amount_paise, status")
        .eq("razorpay_order_id", razorpayOrderId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        id: data.id,
        orderId: data.order_id,
        amountPaise: Number(data.amount_paise),
        status: data.status,
      };
    },
    async settlePending(paymentId, status, razorpayPaymentId) {
      const { data, error } = await db
        .from("payments")
        .update({ status, razorpay_payment_id: razorpayPaymentId })
        .eq("id", paymentId)
        .eq("status", "pending")
        .select("id");
      if (error) throw new Error(error.message);
      return (data ?? []).length > 0;
    },
    async getOrderStatus(orderId) {
      const { data, error } = await db.from("orders").select("status").eq("id", orderId).single();
      if (error) throw new Error(error.message);
      return data.status;
    },
    async markOrderPaid(orderId) {
      const { error } = await db.rpc("transition_order", { p_order_id: orderId, p_to: "paid" });
      if (error) throw new Error(error.message);
    },
  };

  try {
    const outcome = await applyPaymentEvent(store, parsed.data);
    if (outcome === "amount_mismatch" || outcome === "unknown_payment") {
      // Needs a human. Answer 200 so Razorpay does not retry the same bad event forever.
      logError("razorpay-webhook", outcome);
    }
    return json({ outcome });
  } catch (error) {
    // A 5xx makes Razorpay retry, and the retry is safe because the logic is idempotent.
    return serverError("razorpay-webhook", error);
  }
});
