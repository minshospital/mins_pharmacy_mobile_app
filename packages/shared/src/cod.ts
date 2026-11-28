export type CodConfirmOutcome =
  "confirmed" | "already_confirmed" | "order_not_payable" | "no_invoice" | "invoice_mismatch";

// Ports keep this logic testable. The Edge Function supplies the Supabase-backed version.
export interface CodStore {
  getOrderStatus(orderId: string): Promise<string | null>;
  getInvoice(orderId: string): Promise<{
    totalPaise: number;
    matchesProforma: boolean;
    mismatchAcknowledged: boolean;
  } | null>;
  // Creates the pending COD payment unless one already exists for this order.
  ensureCodPayment(orderId: string, amountPaise: number): Promise<void>;
  markOrderCodConfirmed(orderId: string): Promise<void>;
}

export async function confirmCod(store: CodStore, orderId: string): Promise<CodConfirmOutcome> {
  const status = await store.getOrderStatus(orderId);
  if (status === "cod_confirmed") return "already_confirmed";
  if (status !== "payment_pending") return "order_not_payable";

  const invoice = await store.getInvoice(orderId);
  if (!invoice) return "no_invoice";
  // The pharmacist must resolve or knowingly accept a total mismatch before the customer commits to pay.
  if (!invoice.matchesProforma && !invoice.mismatchAcknowledged) return "invoice_mismatch";

  await store.ensureCodPayment(orderId, invoice.totalPaise);
  await store.markOrderCodConfirmed(orderId);
  return "confirmed";
}

export interface CodCollection {
  riderId: string;
  expectedPaise: number;
  collectedPaise: number;
}

export type CollectionCheck =
  { ok: true } | { ok: false; reason: "short" | "excess"; differencePaise: number };

export function checkCodCollection(expectedPaise: number, collectedPaise: number): CollectionCheck {
  if (collectedPaise === expectedPaise) return { ok: true };
  const differencePaise = Math.abs(collectedPaise - expectedPaise);
  return {
    ok: false,
    reason: collectedPaise < expectedPaise ? "short" : "excess",
    differencePaise,
  };
}

export interface RiderCodSummary {
  riderId: string;
  expectedPaise: number;
  collectedPaise: number;
  differencePaise: number;
  deliveries: number;
}

export function summarizeCodByRider(collections: readonly CodCollection[]): RiderCodSummary[] {
  const byRider = new Map<string, RiderCodSummary>();
  for (const item of collections) {
    const current = byRider.get(item.riderId) ?? {
      riderId: item.riderId,
      expectedPaise: 0,
      collectedPaise: 0,
      differencePaise: 0,
      deliveries: 0,
    };
    current.expectedPaise += item.expectedPaise;
    current.collectedPaise += item.collectedPaise;
    current.differencePaise = current.collectedPaise - current.expectedPaise;
    current.deliveries += 1;
    byRider.set(item.riderId, current);
  }
  return [...byRider.values()];
}
