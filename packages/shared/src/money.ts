export type Paise = number;

export function assertPaise(value: number): Paise {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError("Money must be a whole number of paise");
  }
  return value;
}

export function formatRupees(paise: Paise): string {
  assertPaise(paise);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
}

// Timestamps are stored in UTC and shown in India Standard Time.
export function formatKolkata(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
