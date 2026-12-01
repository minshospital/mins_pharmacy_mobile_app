import { ORDER_STATES, type OrderState } from "@minshospital/shared/order-state";

export type StatusTone = "success" | "info" | "warning" | "danger";

export type StatusPresentation = {
  chip: string;
  title: string;
  message: string;
  tone: StatusTone;
};

const PRESENTATION: Record<OrderState, StatusPresentation> = {
  prescription_submitted: {
    chip: "Submitted",
    title: "Submitted",
    message: "Waiting for a pharmacist to review your prescription.",
    tone: "info",
  },
  under_review: {
    chip: "In Review",
    title: "In Review",
    message: "A pharmacist is checking your prescription.",
    tone: "info",
  },
  needs_clarification: {
    chip: "Action Needed",
    title: "Action Needed",
    message: "The pharmacist needs a clearer photo. Please upload your prescription again.",
    tone: "warning",
  },
  rejected: {
    chip: "Rejected",
    title: "Not Approved",
    message: "The pharmacist could not approve this prescription.",
    tone: "danger",
  },
  proforma_sent: {
    chip: "Quote Pending",
    title: "Quote Ready",
    message: "Review the quote and approve it to continue.",
    tone: "warning",
  },
  proforma_rejected: {
    chip: "Quote Declined",
    title: "Quote Declined",
    message: "You declined the quote for this order.",
    tone: "danger",
  },
  approved: {
    chip: "In Progress",
    title: "In Progress",
    message: "The pharmacy is preparing your tax invoice.",
    tone: "info",
  },
  invoice_created: {
    chip: "In Progress",
    title: "In Progress",
    message: "The pharmacy is preparing your tax invoice.",
    tone: "info",
  },
  payment_pending: {
    chip: "Action Needed",
    title: "Invoice Ready",
    message: "Choose cash on delivery to confirm your order.",
    tone: "warning",
  },
  paid: {
    chip: "Confirmed",
    title: "Confirmed",
    message: "Your order is confirmed and will be packed soon.",
    tone: "info",
  },
  cod_confirmed: {
    chip: "Confirmed",
    title: "Confirmed",
    message: "Your order is confirmed and will be packed soon.",
    tone: "info",
  },
  packing: {
    chip: "Packing",
    title: "Packing",
    message: "Your medicines are being packed.",
    tone: "info",
  },
  out_for_delivery: {
    chip: "Out for Delivery",
    title: "Out for Delivery",
    message: "Your order is on the way.",
    tone: "info",
  },
  delivered: {
    chip: "Delivered",
    title: "Delivered",
    message: "Your order has been delivered.",
    tone: "success",
  },
  delivery_failed: {
    chip: "Delivery Failed",
    title: "Delivery Failed",
    message: "We could not deliver your order. The pharmacy will contact you.",
    tone: "danger",
  },
  cancelled: {
    chip: "Cancelled",
    title: "Cancelled",
    message: "This order was cancelled.",
    tone: "danger",
  },
};

const FALLBACK: StatusPresentation = {
  chip: "In Progress",
  title: "In Progress",
  message: "Your order is being processed.",
  tone: "info",
};

function isOrderState(value: string): value is OrderState {
  return (ORDER_STATES as readonly string[]).includes(value);
}

export function presentStatus(status: string): StatusPresentation {
  return isOrderState(status) ? PRESENTATION[status] : FALLBACK;
}

export const TIMELINE_LABELS = [
  "Prescription Received",
  "Quote Ready",
  "Invoice Generated",
  "Packing Order",
  "Out for Delivery",
  "Delivered",
] as const;

// Which timeline step each state belongs to. Cancelled has no step: it ends wherever it happened.
const STEP_OF: Record<OrderState, number | null> = {
  prescription_submitted: 0,
  under_review: 0,
  needs_clarification: 0,
  rejected: 0,
  proforma_sent: 1,
  proforma_rejected: 1,
  approved: 1,
  invoice_created: 2,
  payment_pending: 2,
  paid: 2,
  cod_confirmed: 2,
  packing: 3,
  out_for_delivery: 4,
  delivery_failed: 4,
  delivered: 5,
  cancelled: null,
};

function stepOf(state: string): number | null {
  return isOrderState(state) ? STEP_OF[state] : null;
}

export type OrderEventView = { toState: string; createdAt: string };

export type TimelineStep = {
  label: string;
  state: "done" | "current" | "pending";
  at: string | null;
};

export function buildTimeline(
  status: string,
  createdAt: string,
  events: OrderEventView[],
): TimelineStep[] {
  const reachedSteps = [status, ...events.map((e) => e.toState)]
    .map(stepOf)
    .filter((step): step is number => step !== null);
  const reached = Math.max(0, ...reachedSteps);
  const finished = status === "delivered";

  const firstAt = (step: number): string | null => {
    if (step === 0) return createdAt;
    const sorted = [...events].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return sorted.find((e) => stepOf(e.toState) === step)?.createdAt ?? null;
  };

  return TIMELINE_LABELS.map((label, index) => {
    const state = index < reached || finished ? "done" : index === reached ? "current" : "pending";
    return { label, state, at: state === "pending" ? null : firstAt(index) };
  });
}
