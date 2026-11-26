import type { PharmacyProvider } from "./pharmacy-provider.ts";
import type { Stock } from "./schemas.ts";

export interface ApprovalLine {
  medicineId: string;
  name: string;
  quantity: number;
}

export interface StockShortage extends ApprovalLine {
  available: number;
}

export type ApproveProformaOutcome =
  | { outcome: "approved"; stockSource: "live" | "cache" }
  | { outcome: "already_approved" }
  | { outcome: "not_awaiting_approval" }
  | { outcome: "stock_changed"; shortages: StockShortage[] };

// Ports keep this logic testable. The Edge Function supplies the Supabase-backed version.
export interface ApproveProformaStore {
  getOrderStatus(orderId: string): Promise<string | null>;
  // Lines of the latest proforma that the customer is charged for (in stock when it was sent).
  getChargedLines(orderId: string): Promise<ApprovalLine[]>;
  // Units in the stock cache whose expiry month is not before currentMonth (YYYY-MM).
  getCachedAvailable(medicineId: string, currentMonth: string): Promise<number>;
  markApproved(orderId: string): Promise<void>;
}

export interface ApproveProformaDeps {
  store: ApproveProformaStore;
  provider: PharmacyProvider;
  now?: Date;
}

const IST_MONTH = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
});

// Expiry months are compared in IST, the same way send_proforma does in the database.
export function istMonth(date: Date): string {
  return IST_MONTH.format(date).slice(0, 7);
}

export function sumUnexpired(batches: readonly Stock[], currentMonth: string): number {
  return batches
    .filter((batch) => batch.expiry >= currentMonth)
    .reduce((total, batch) => total + batch.quantity, 0);
}

// The live pharmacy check is preferred. When the pharmacy software is unreachable the latest
// synced cache is used instead, so customers can still approve while it is down.
async function availableUnits(
  deps: ApproveProformaDeps,
  medicineId: string,
  currentMonth: string,
): Promise<{ available: number; source: "live" | "cache" }> {
  const live = await deps.provider.getStock(medicineId);
  if (live.ok) return { available: sumUnexpired(live.value, currentMonth), source: "live" };
  if (live.error.code === "not_found") return { available: 0, source: "live" };
  return {
    available: await deps.store.getCachedAvailable(medicineId, currentMonth),
    source: "cache",
  };
}

export async function approveProforma(
  deps: ApproveProformaDeps,
  orderId: string,
): Promise<ApproveProformaOutcome> {
  const status = await deps.store.getOrderStatus(orderId);
  if (status === "approved") return { outcome: "already_approved" };
  if (status !== "proforma_sent") return { outcome: "not_awaiting_approval" };

  const currentMonth = istMonth(deps.now ?? new Date());
  const lines = await deps.store.getChargedLines(orderId);
  const shortages: StockShortage[] = [];
  let usedCache = false;

  for (const line of lines) {
    const { available, source } = await availableUnits(deps, line.medicineId, currentMonth);
    if (source === "cache") usedCache = true;
    if (available < line.quantity) shortages.push({ ...line, available });
  }

  if (shortages.length > 0) return { outcome: "stock_changed", shortages };

  await deps.store.markApproved(orderId);
  return { outcome: "approved", stockSource: usedCache ? "cache" : "live" };
}
