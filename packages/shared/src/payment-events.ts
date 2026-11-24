import type { RazorpayWebhook } from "./razorpay.ts";

export interface PaymentRecord {
  id: string;
  orderId: string;
  amountPaise: number;
  status: "pending" | "succeeded" | "failed" | "refunded";
}

// Ports keep this logic testable. The Edge Function supplies the Supabase-backed version.
export interface PaymentStore {
  findByRazorpayOrderId(razorpayOrderId: string): Promise<PaymentRecord | null>;
  // Only changes a row that is still pending. Returns false when it was already settled.
  settlePending(
    paymentId: string,
    status: "succeeded" | "failed",
    razorpayPaymentId: string,
  ): Promise<boolean>;
  getOrderStatus(orderId: string): Promise<string>;
  markOrderPaid(orderId: string): Promise<void>;
}

export type PaymentOutcome =
  | "paid"
  | "already_processed"
  | "failed_recorded"
  | "ignored_event"
  | "unknown_payment"
  | "amount_mismatch";

export async function applyPaymentEvent(
  store: PaymentStore,
  event: RazorpayWebhook,
): Promise<PaymentOutcome> {
  if (event.event !== "payment.captured" && event.event !== "payment.failed") {
    return "ignored_event";
  }
  const entity = event.payload.payment.entity;
  const payment = await store.findByRazorpayOrderId(entity.order_id);
  if (!payment) return "unknown_payment";
  if (payment.amountPaise !== entity.amount) return "amount_mismatch";

  if (event.event === "payment.failed") {
    const changed = await store.settlePending(payment.id, "failed", entity.id);
    return changed ? "failed_recorded" : "already_processed";
  }

  const changed = await store.settlePending(payment.id, "succeeded", entity.id);
  // A retry can arrive after the payment was saved but before the order moved on, so check every time.
  if ((await store.getOrderStatus(payment.orderId)) === "payment_pending") {
    await store.markOrderPaid(payment.orderId);
    return "paid";
  }
  return changed ? "paid" : "already_processed";
}
