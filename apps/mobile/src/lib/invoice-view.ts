// The customer sees the invoice once the pharmacist has sent it for payment, and from then on.
const INVOICE_VISIBLE_STATES = new Set([
  "payment_pending",
  "paid",
  "cod_confirmed",
  "packing",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
]);

export function showsInvoice(status: string): boolean {
  return INVOICE_VISIBLE_STATES.has(status);
}

// How long a download link stays valid. Long enough to open, short enough not to be shared.
export const INVOICE_URL_SECONDS = 60;

type FunctionErrorBody = { error?: unknown };

// confirm-cod answers a refusal with a plain-language message in `error`.
export function codErrorMessage(body: unknown): string {
  if (typeof body === "object" && body !== null) {
    const { error } = body as FunctionErrorBody;
    if (typeof error === "string" && error.length > 0) return error;
  }
  return "We could not confirm cash on delivery. Please try again.";
}
