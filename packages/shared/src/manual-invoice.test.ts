import { describe, expect, it } from "vitest";
import {
  buildManualInvoice,
  ManualInvoiceInputSchema,
  proformaToInvoiceDraft,
  rupeesInput,
  type ManualInvoiceInput,
} from "./manual-invoice.ts";

const paracetamol = {
  medicineName: "Paracetamol 500mg",
  batch: "B100",
  expiry: "2027-06",
  quantity: 2,
  unitPrice: "30.50",
  gstRatePercent: 12,
};
const cetirizine = {
  medicineName: "Cetirizine 10mg",
  batch: "C7",
  expiry: "2028-01",
  quantity: 1,
  unitPrice: "1,200",
  gstRatePercent: 12,
};

const input: ManualInvoiceInput = {
  invoiceNumber: "INV-42",
  invoiceDate: "2026-11-30",
  lines: [paracetamol, cetirizine],
  cgst: "70.81",
  sgst: "70.81",
  igst: "0",
};

describe("buildManualInvoice", () => {
  it("converts rupees to paise and totals the lines", () => {
    const result = buildManualInvoice(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.invoice.lines.map((l) => l.lineTotalPaise)).toEqual([6100, 120000]);
    expect(result.invoice.totalPaise).toBe(126100);
    expect(result.invoice.cgstPaise).toBe(7081);
    expect(result.invoice.igstPaise).toBe(0);
  });

  it("keeps the IST calendar day when stored in UTC", () => {
    const result = buildManualInvoice(input);
    if (!result.ok) throw new Error(result.message);
    expect(result.invoice.invoiceDate).toBe("2026-11-30T06:30:00.000Z");
  });

  it("names the line with a bad price", () => {
    const result = buildManualInvoice({
      ...input,
      lines: [paracetamol, { ...cetirizine, unitPrice: "12.345" }],
    });
    expect(result).toEqual({ ok: false, message: "Price on line 2 is not a valid amount." });
  });

  it("rejects a bad GST amount", () => {
    expect(buildManualInvoice({ ...input, igst: "abc" })).toEqual({
      ok: false,
      message: "IGST is not a valid amount.",
    });
  });

  it("rejects GST larger than the total", () => {
    const result = buildManualInvoice({ ...input, igst: "5000" });
    expect(result).toEqual({ ok: false, message: "GST cannot be more than the invoice total." });
  });

  it("rejects an impossible date", () => {
    expect(buildManualInvoice({ ...input, invoiceDate: "2026-13-45" }).ok).toBe(false);
  });
});

describe("ManualInvoiceInputSchema", () => {
  it("coerces form strings for quantity and GST rate", () => {
    const parsed = ManualInvoiceInputSchema.parse({
      ...input,
      lines: [{ ...paracetamol, quantity: "3", gstRatePercent: "5" }],
    });
    expect(parsed.lines[0]).toMatchObject({ quantity: 3, gstRatePercent: 5 });
  });

  it("rejects a malformed expiry", () => {
    const result = ManualInvoiceInputSchema.safeParse({
      ...input,
      lines: [{ ...paracetamol, expiry: "06/2027" }],
    });
    expect(result.success).toBe(false);
  });

  it("requires at least one line", () => {
    expect(ManualInvoiceInputSchema.safeParse({ ...input, lines: [] }).success).toBe(false);
  });
});

describe("proformaToInvoiceDraft", () => {
  it("drops out-of-stock lines and splits the included GST", () => {
    const draft = proformaToInvoiceDraft([
      {
        medicineId: "m1",
        name: "Paracetamol 500mg",
        quantity: 2,
        unitPricePaise: 3000,
        gstRatePercent: 12,
        inStock: true,
      },
      {
        medicineId: "m2",
        name: "Out of stock",
        quantity: 1,
        unitPricePaise: 9999,
        gstRatePercent: 12,
        inStock: false,
      },
    ]);
    expect(draft.lines).toEqual([
      { medicineName: "Paracetamol 500mg", quantity: 2, unitPricePaise: 3000, gstRatePercent: 12 },
    ]);
    // GST inside ₹60 at 12% is ₹6.43, split 3.21 + 3.22.
    expect(draft.cgstPaise + draft.sgstPaise).toBe(643);
    expect(draft.cgstPaise).toBe(321);
  });
});

describe("rupeesInput", () => {
  it("formats paise for an editable field that parses back", () => {
    expect(rupeesInput(3050)).toBe("30.50");
    expect(rupeesInput(5)).toBe("0.05");
    expect(rupeesInput(120000)).toBe("1200.00");
  });
});
