import { describe, expect, it } from "vitest";
import { compareInvoiceToProforma, calculateProforma, type ProformaLine } from "./proforma.ts";
import { formatRupees } from "./money.ts";
import type { Invoice } from "./schemas.ts";

const lines: ProformaLine[] = [
  {
    medicineId: "a",
    name: "A",
    quantity: 2,
    unitPricePaise: 5600,
    gstRatePercent: 12,
    inStock: true,
  },
  {
    medicineId: "b",
    name: "B",
    quantity: 1,
    unitPricePaise: 10000,
    gstRatePercent: 5,
    inStock: false,
  },
];

describe("calculateProforma", () => {
  it("skips out-of-stock lines and keeps everything in whole paise", () => {
    const totals = calculateProforma(lines, 3000);
    expect(totals.subtotalPaise).toBe(11200);
    expect(totals.gstIncludedPaise).toBe(1200);
    expect(totals.totalPaise).toBe(14200);
  });

  it("rejects fractional paise", () => {
    expect(() => calculateProforma(lines, 10.5)).toThrow(RangeError);
  });
});

describe("compareInvoiceToProforma", () => {
  const invoice: Invoice = {
    invoiceNumber: "INV-1",
    invoiceDate: "2026-01-01T10:00:00+05:30",
    lines: [
      {
        medicineName: "A",
        batch: "B1",
        expiry: "2027-01",
        quantity: 2,
        unitPricePaise: 5600,
        gstRatePercent: 12,
        lineTotalPaise: 11200,
      },
    ],
    cgstPaise: 600,
    sgstPaise: 600,
    igstPaise: 0,
    totalPaise: 11200,
  };

  it("matches when the totals agree", () => {
    expect(compareInvoiceToProforma(invoice, calculateProforma(lines, 3000))).toEqual({
      matches: true,
    });
  });

  it("reports the difference when they do not", () => {
    const result = compareInvoiceToProforma(
      { ...invoice, totalPaise: 12000 },
      calculateProforma(lines, 3000),
    );
    expect(result).toEqual({ matches: false, differencePaise: 800 });
  });
});

describe("formatRupees", () => {
  it("formats paise as rupees", () => {
    expect(formatRupees(123450)).toContain("1,234.50");
  });
});
