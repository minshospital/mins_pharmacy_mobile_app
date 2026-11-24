import type { PharmacyProvider, PharmacyResult } from "./pharmacy-provider.ts";
import { InvoiceSchema, type Invoice, type Medicine, type Stock } from "./schemas.ts";

// Where a pharmacist-entered invoice and uploaded PDF are kept. Supplied by the server code.
export interface ManualInvoiceSource {
  findInvoice(invoiceNumber: string): Promise<unknown | null>;
  findPdf(invoiceNumber: string): Promise<Uint8Array | null>;
}

const NOT_CONFIGURED = "No pharmacy system is connected. Medicine data is not available.";

// Fallback when the pharmacy software has no API. Invoice details and PDF come from the pharmacist.
export class ManualInvoiceProvider implements PharmacyProvider {
  constructor(private readonly source: ManualInvoiceSource) {}

  async searchMedicines(): Promise<PharmacyResult<Medicine[]>> {
    return { ok: false, error: { code: "unavailable", message: NOT_CONFIGURED } };
  }

  async getStock(): Promise<PharmacyResult<Stock[]>> {
    return { ok: false, error: { code: "unavailable", message: NOT_CONFIGURED } };
  }

  async getInvoice(invoiceNumber: string): Promise<PharmacyResult<Invoice>> {
    const raw = await this.source.findInvoice(invoiceNumber);
    if (raw === null) {
      return { ok: false, error: { code: "not_found", message: "Invoice not found" } };
    }
    const parsed = InvoiceSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: { code: "invalid_response", message: "Invoice failed validation" },
      };
    }
    return { ok: true, value: parsed.data };
  }

  async getInvoicePdf(invoiceNumber: string): Promise<PharmacyResult<Uint8Array>> {
    const pdf = await this.source.findPdf(invoiceNumber);
    if (pdf === null) {
      return { ok: false, error: { code: "not_found", message: "Invoice PDF not uploaded" } };
    }
    return { ok: true, value: pdf };
  }
}
