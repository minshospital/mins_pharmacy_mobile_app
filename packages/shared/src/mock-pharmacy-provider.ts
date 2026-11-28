import type { PharmacyProvider, PharmacyResult } from "./pharmacy-provider.ts";
import { InvoiceSchema, type Invoice, type Medicine, type Stock } from "./schemas.ts";

const MEDICINES: Medicine[] = [
  {
    id: "med-1",
    name: "Paracetamol 500mg (strip of 10)",
    mrpPaise: 3000,
    gstRatePercent: 12,
    schedule: "OTC",
  },
  {
    id: "med-2",
    name: "Amoxicillin 500mg (strip of 10)",
    mrpPaise: 12000,
    gstRatePercent: 12,
    schedule: "H",
  },
];

const STOCK: Stock[] = [
  { medicineId: "med-1", quantity: 50, batch: "B100", expiry: "2027-06" },
  { medicineId: "med-2", quantity: 0, batch: "B200", expiry: "2027-01" },
];

export interface MockPharmacyOptions {
  invoices?: Invoice[];
  unavailable?: boolean;
  // False simulates pharmacy software with no PDF endpoint.
  pdfs?: boolean;
}

// Fake data only. Used until the real pharmacy software is confirmed.
export class MockPharmacyProvider implements PharmacyProvider {
  private readonly invoices: Map<string, Invoice>;
  private readonly unavailable: boolean;
  private readonly pdfs: boolean;

  constructor(options: MockPharmacyOptions = {}) {
    this.invoices = new Map((options.invoices ?? []).map((inv) => [inv.invoiceNumber, inv]));
    this.unavailable = options.unavailable ?? false;
    this.pdfs = options.pdfs ?? true;
  }

  async searchMedicines(query: string): Promise<PharmacyResult<Medicine[]>> {
    if (this.unavailable) return this.down();
    const needle = query.trim().toLowerCase();
    return { ok: true, value: MEDICINES.filter((m) => m.name.toLowerCase().includes(needle)) };
  }

  async getStock(medicineId: string): Promise<PharmacyResult<Stock[]>> {
    if (this.unavailable) return this.down();
    return { ok: true, value: STOCK.filter((s) => s.medicineId === medicineId) };
  }

  async getInvoice(invoiceNumber: string): Promise<PharmacyResult<Invoice>> {
    if (this.unavailable) return this.down();
    const found = this.invoices.get(invoiceNumber);
    if (!found) return { ok: false, error: { code: "not_found", message: "Invoice not found" } };
    const parsed = InvoiceSchema.safeParse(found);
    if (!parsed.success) {
      return {
        ok: false,
        error: { code: "invalid_response", message: "Invoice failed validation" },
      };
    }
    return { ok: true, value: parsed.data };
  }

  async getInvoicePdf(invoiceNumber: string): Promise<PharmacyResult<Uint8Array>> {
    if (this.unavailable) return this.down();
    if (!this.pdfs || !this.invoices.has(invoiceNumber)) {
      return { ok: false, error: { code: "not_found", message: "Invoice not found" } };
    }
    return { ok: true, value: new Uint8Array([0x25, 0x50, 0x44, 0x46]) };
  }

  private down(): { ok: false; error: { code: "unavailable"; message: string } } {
    return {
      ok: false,
      error: { code: "unavailable", message: "Pharmacy system is not reachable" },
    };
  }
}
