import type { OrderState } from "@minshospital/shared";

export type StatusTone = "success" | "info" | "warning" | "danger" | "neutral";

// Mirrors the customer app's chip colours so staff and customers see the same signal.
export const STATUS_TONES: Record<OrderState, StatusTone> = {
  prescription_submitted: "info",
  under_review: "info",
  needs_clarification: "warning",
  rejected: "danger",
  proforma_sent: "warning",
  proforma_rejected: "danger",
  approved: "success",
  invoice_created: "info",
  payment_pending: "warning",
  paid: "success",
  cod_confirmed: "success",
  packing: "info",
  out_for_delivery: "info",
  delivered: "success",
  delivery_failed: "danger",
  cancelled: "neutral",
};
