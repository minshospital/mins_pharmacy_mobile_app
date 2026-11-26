import type { OrderState } from "@minshospital/shared";

export const STATUS_LABELS: Record<OrderState, string> = {
  prescription_submitted: "New",
  under_review: "Under review",
  needs_clarification: "Waiting on customer",
  rejected: "Rejected",
  proforma_sent: "Proforma sent",
  proforma_rejected: "Proforma rejected",
  approved: "Approved",
  invoice_created: "Invoiced",
  payment_pending: "Payment pending",
  paid: "Paid",
  cod_confirmed: "COD confirmed",
  packing: "Packing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  delivery_failed: "Delivery failed",
  cancelled: "Cancelled",
};
