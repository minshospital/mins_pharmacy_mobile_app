import { describe, expect, it } from "vitest";
import { ManualInvoiceProvider, type ManualInvoiceSource } from "./manual-invoice-provider.ts";

const validInvoice = {
  invoiceNumber: "INV-1",
  invoiceDate: "2026-11-24T10:00:00+05:30",
  lines: [
    {
      medicineName: "Paracetamol 500mg",
      batch: "B100",
      expiry: "2027-06",
      quantity: 2,
      unitPricePaise: 3000,
      gstRatePercent: 12,
      lineTotalPaise: 6000,
    },
  ],
  cgstPaise: 321,
  sgstPaise: 321,
  igstPaise: 0,
  totalPaise: 6000,
};

function source(overrides: Partial<ManualInvoiceSource> = {}): ManualInvoiceSource {
  return {
    findInvoice: async () => validInvoice,
    findPdf: async () => new Uint8Array([1, 2, 3]),
    ...overrides,
  };
}

describe("ManualInvoiceProvider", () => {
  it("returns a validated invoice and its PDF", async () => {
    const provider = new ManualInvoiceProvider(source());
    const invoice = await provider.getInvoice("INV-1");
    expect(invoice.ok && invoice.value.totalPaise).toBe(6000);
    const pdf = await provider.getInvoicePdf("INV-1");
    expect(pdf.ok && pdf.value.length).toBe(3);
  });

  it("reports an unknown invoice number as not found", async () => {
    const provider = new ManualInvoiceProvider(
      source({ findInvoice: async () => null, findPdf: async () => null }),
    );
    expect(await provider.getInvoice("INV-9")).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
    expect(await provider.getInvoicePdf("INV-9")).toMatchObject({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("rejects an invoice whose lines do not add up to the total", async () => {
    const provider = new ManualInvoiceProvider(
      source({ findInvoice: async () => ({ ...validInvoice, totalPaise: 5000 }) }),
    );
    expect(await provider.getInvoice("INV-1")).toMatchObject({
      ok: false,
      error: { code: "invalid_response" },
    });
  });

  it("says medicine data is unavailable instead of failing", async () => {
    const provider = new ManualInvoiceProvider(source());
    expect(await provider.searchMedicines()).toMatchObject({
      ok: false,
      error: { code: "unavailable" },
    });
    expect(await provider.getStock()).toMatchObject({ ok: false, error: { code: "unavailable" } });
  });
});
