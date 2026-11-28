import { describe, expect, it } from "vitest";
import { linkInvoice, type InvoiceLinkStore } from "./invoice-link.ts";
import { MockPharmacyProvider } from "./mock-pharmacy-provider.ts";
import type { ProformaTotals } from "./proforma.ts";
import type { Invoice } from "./schemas.ts";

const invoice: Invoice = {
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

const proforma: ProformaTotals = {
  subtotalPaise: 6000,
  gstIncludedPaise: 643,
  deliveryFeePaise: 4000,
  totalPaise: 10000,
};

class FakeStore implements InvoiceLinkStore {
  status: string | null = "approved";
  proforma: ProformaTotals | null = proforma;
  owners = new Map<string, string>();
  saved: { matchesProforma: boolean; pdfPath: string | null }[] = [];
  deleted = 0;
  failTransition = false;
  released: string[] = [];
  releaseSucceeds = true;

  async getOrderStatus(): Promise<string | null> {
    return this.status;
  }
  async getLatestProforma(): Promise<ProformaTotals | null> {
    return this.proforma;
  }
  async findOrderByInvoiceNumber(n: string): Promise<string | null> {
    return this.owners.get(n) ?? null;
  }
  async uploadInvoicePdf(orderId: string): Promise<string> {
    return `${orderId}/invoice.pdf`;
  }
  async saveInvoice(record: { matchesProforma: boolean; pdfPath: string | null }): Promise<void> {
    this.saved.push({ matchesProforma: record.matchesProforma, pdfPath: record.pdfPath });
  }
  async deleteInvoice(): Promise<void> {
    this.deleted += 1;
  }
  async markInvoiceCreated(): Promise<void> {
    if (this.failTransition) throw new Error("invalid_transition");
  }
  async releaseForPayment(orderId: string): Promise<boolean> {
    this.released.push(orderId);
    return this.releaseSucceeds;
  }
}

const provider = () => new MockPharmacyProvider({ invoices: [invoice] });

describe("linkInvoice", () => {
  it("links a matching invoice and stores its PDF", async () => {
    const store = new FakeStore();
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: " INV-1 " },
    );
    expect(result).toEqual({
      ok: true,
      matchesProforma: true,
      differencePaise: 0,
      pdfMissing: false,
      releasedForPayment: true,
    });
    expect(store.saved).toEqual([{ matchesProforma: true, pdfPath: "o1/invoice.pdf" }]);
    expect(store.released).toEqual(["o1"]);
  });

  it("reports a matching invoice as not released when the release fails", async () => {
    const store = new FakeStore();
    store.releaseSucceeds = false;
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toMatchObject({ ok: true, matchesProforma: true, releasedForPayment: false });
  });

  it("holds a matching invoice without a PDF for a manual upload", async () => {
    const store = new FakeStore();
    const noPdf = new MockPharmacyProvider({ invoices: [invoice], pdfs: false });
    const result = await linkInvoice(
      { provider: noPdf, store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toMatchObject({ ok: true, pdfMissing: true, releasedForPayment: false });
    expect(store.released).toEqual([]);
  });

  it("flags a total that differs from the approved proforma", async () => {
    const store = new FakeStore();
    store.proforma = { ...proforma, subtotalPaise: 5000 };
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toMatchObject({
      ok: true,
      matchesProforma: false,
      differencePaise: 1000,
      releasedForPayment: false,
    });
    expect(store.released).toEqual([]);
  });

  it("rejects an invoice number already linked to another order", async () => {
    const store = new FakeStore();
    store.owners.set("INV-1", "other-order");
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toEqual({ ok: false, reason: "invoice_already_linked" });
    expect(store.saved).toHaveLength(0);
  });

  it("rejects an order that is not approved", async () => {
    const store = new FakeStore();
    store.status = "proforma_sent";
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toEqual({ ok: false, reason: "order_not_approved" });
  });

  it("reports an unknown invoice number from the pharmacy", async () => {
    const store = new FakeStore();
    const result = await linkInvoice(
      { provider: provider(), store },
      { orderId: "o1", invoiceNumber: "NOPE" },
    );
    expect(result).toMatchObject({
      ok: false,
      reason: "pharmacy_error",
      pharmacyError: { code: "not_found" },
    });
  });

  it("degrades with a clear error when the pharmacy is unreachable", async () => {
    const store = new FakeStore();
    const down = new MockPharmacyProvider({ unavailable: true });
    const result = await linkInvoice(
      { provider: down, store },
      { orderId: "o1", invoiceNumber: "INV-1" },
    );
    expect(result).toMatchObject({
      ok: false,
      reason: "pharmacy_error",
      pharmacyError: { code: "unavailable" },
    });
    expect(store.saved).toHaveLength(0);
  });

  it("removes the saved invoice if the order cannot move to invoice_created", async () => {
    const store = new FakeStore();
    store.failTransition = true;
    await expect(
      linkInvoice({ provider: provider(), store }, { orderId: "o1", invoiceNumber: "INV-1" }),
    ).rejects.toThrow("invalid_transition");
    expect(store.deleted).toBe(1);
  });
});
