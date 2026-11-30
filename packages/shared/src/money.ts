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

// Parses a rupee amount typed by staff ("30", "30.5", "1,250.00") into paise without float maths.
export function parseRupees(input: string): Paise | null {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(input.trim().replace(/,/g, ""));
  if (!match) return null;
  const [, rupees, fraction = ""] = match;
  return Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
}

// Splits a staff-entered list on commas, spaces or new lines, dropping blanks.
export function splitList(input: string): string[] {
  return input
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}
