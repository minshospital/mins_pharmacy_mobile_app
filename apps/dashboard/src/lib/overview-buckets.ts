import type { OrderState } from "@minshospital/shared";

export type BucketKey = "needsReview" | "waitingOnCustomer" | "readyToInvoice" | "inFulfilment";

export const BUCKET_STATES: Record<BucketKey, readonly OrderState[]> = {
  needsReview: ["prescription_submitted", "under_review", "proforma_rejected"],
  waitingOnCustomer: ["needs_clarification", "proforma_sent"],
  readyToInvoice: ["approved"],
  inFulfilment: [
    "invoice_created",
    "payment_pending",
    "paid",
    "cod_confirmed",
    "packing",
    "out_for_delivery",
  ],
};

export const OPEN_STATES: readonly OrderState[] = Object.values(BUCKET_STATES).flat();

export type BucketCounts = Record<BucketKey, number>;

export function bucketCounts(statuses: readonly OrderState[]): BucketCounts {
  const counts: BucketCounts = {
    needsReview: 0,
    waitingOnCustomer: 0,
    readyToInvoice: 0,
    inFulfilment: 0,
  };
  for (const status of statuses) {
    for (const key of Object.keys(BUCKET_STATES) as BucketKey[]) {
      if (BUCKET_STATES[key].includes(status)) counts[key] += 1;
    }
  }
  return counts;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// India has no daylight saving, so a fixed +05:30 offset is exact.
export function istDayStartUtc(now: Date = new Date()): Date {
  const istMs = now.getTime() + IST_OFFSET_MS;
  return new Date(Math.floor(istMs / DAY_MS) * DAY_MS - IST_OFFSET_MS);
}
