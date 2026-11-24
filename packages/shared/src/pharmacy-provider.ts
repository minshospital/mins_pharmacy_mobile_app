import type { Invoice, Medicine, Stock } from "./schemas.ts";

export type PharmacyError =
  | { code: "unavailable"; message: string }
  | { code: "not_found"; message: string }
  | { code: "invalid_response"; message: string };

export type PharmacyResult<T> = { ok: true; value: T } | { ok: false; error: PharmacyError };

// Read-only by design: invoices are created in the pharmacy software, never in this app.
export interface PharmacyProvider {
  searchMedicines(query: string): Promise<PharmacyResult<Medicine[]>>;
  getStock(medicineId: string): Promise<PharmacyResult<Stock[]>>;
  getInvoice(invoiceNumber: string): Promise<PharmacyResult<Invoice>>;
  getInvoicePdf(invoiceNumber: string): Promise<PharmacyResult<Uint8Array>>;
}
