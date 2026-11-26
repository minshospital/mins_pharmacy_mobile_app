export interface Batch {
  quantity: number;
  expiry: string; // YYYY-MM
}

export interface StockSummary {
  available: number;
  nearestExpiry: string | null;
  expiresSoon: boolean;
}

const SHORT_EXPIRY_MONTHS = 3;

// The current month in IST as YYYY-MM, matching how send_proforma decides a batch is expired.
export function currentIstMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}`;
}

function addMonths(month: string, count: number): string {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  const index = year * 12 + (mon - 1) + count;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

// Expired batches do not count, the same rule the database uses when it prices a proforma.
export function summariseStock(batches: readonly Batch[], month: string): StockSummary {
  const usable = batches.filter((b) => b.expiry >= month && b.quantity > 0);
  const available = usable.reduce((sum, b) => sum + b.quantity, 0);
  const nearestExpiry = usable.map((b) => b.expiry).sort()[0] ?? null;
  return {
    available,
    nearestExpiry,
    expiresSoon: nearestExpiry !== null && nearestExpiry < addMonths(month, SHORT_EXPIRY_MONTHS),
  };
}
