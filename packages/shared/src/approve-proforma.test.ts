import { describe, expect, it, vi } from "vitest";
import {
  approveProforma,
  istMonth,
  sumUnexpired,
  type ApproveProformaStore,
} from "./approve-proforma.ts";
import type { PharmacyProvider, PharmacyResult } from "./pharmacy-provider.ts";
import type { Stock } from "./schemas.ts";

const NOW = new Date("2026-11-26T08:00:00Z");

function makeStore(overrides: Partial<ApproveProformaStore> = {}): ApproveProformaStore {
  return {
    getOrderStatus: vi.fn().mockResolvedValue("proforma_sent"),
    getChargedLines: vi.fn().mockResolvedValue([
      { medicineId: "m1", name: "Test A", quantity: 2 },
      { medicineId: "m2", name: "Test B", quantity: 1 },
    ]),
    getCachedAvailable: vi.fn().mockResolvedValue(10),
    markApproved: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function batch(medicineId: string, quantity: number, expiry = "2099-01"): Stock {
  return { medicineId, batch: `${medicineId}-b`, quantity, expiry };
}

function makeProvider(
  getStock: (id: string) => Promise<PharmacyResult<Stock[]>>,
): PharmacyProvider {
  const unused = () => Promise.reject(new Error("not used"));
  return { getStock, searchMedicines: unused, getInvoice: unused, getInvoicePdf: unused };
}

const liveStock = makeProvider(async (id) => ({ ok: true, value: [batch(id, 5)] }));
const pharmacyDown = makeProvider(async () => ({
  ok: false,
  error: { code: "unavailable", message: "down" },
}));

describe("approveProforma", () => {
  it("approves after a live stock check", async () => {
    const store = makeStore();
    const result = await approveProforma({ store, provider: liveStock, now: NOW }, "o1");
    expect(result).toEqual({ outcome: "approved", stockSource: "live" });
    expect(store.markApproved).toHaveBeenCalledWith("o1");
    expect(store.getCachedAvailable).not.toHaveBeenCalled();
  });

  it("does nothing on a repeated request", async () => {
    const store = makeStore({ getOrderStatus: vi.fn().mockResolvedValue("approved") });
    const result = await approveProforma({ store, provider: liveStock, now: NOW }, "o1");
    expect(result).toEqual({ outcome: "already_approved" });
    expect(store.markApproved).not.toHaveBeenCalled();
  });

  it.each(["under_review", "proforma_rejected", "cancelled", null])(
    "refuses an order in state %s",
    async (status) => {
      const store = makeStore({ getOrderStatus: vi.fn().mockResolvedValue(status) });
      const result = await approveProforma({ store, provider: liveStock, now: NOW }, "o1");
      expect(result).toEqual({ outcome: "not_awaiting_approval" });
      expect(store.markApproved).not.toHaveBeenCalled();
    },
  );

  it("reports lines the live check finds short and does not approve", async () => {
    const store = makeStore();
    const provider = makeProvider(async (id) => ({
      ok: true,
      value: id === "m1" ? [batch(id, 1), batch(id, 9, "2026-10")] : [batch(id, 3)],
    }));
    const result = await approveProforma({ store, provider, now: NOW }, "o1");
    expect(result).toEqual({
      outcome: "stock_changed",
      shortages: [{ medicineId: "m1", name: "Test A", quantity: 2, available: 1 }],
    });
    expect(store.markApproved).not.toHaveBeenCalled();
  });

  it("treats a medicine the pharmacy no longer knows as out of stock", async () => {
    const store = makeStore();
    const provider = makeProvider(async () => ({
      ok: false,
      error: { code: "not_found", message: "gone" },
    }));
    const result = await approveProforma({ store, provider, now: NOW }, "o1");
    expect(result.outcome).toBe("stock_changed");
    expect(store.getCachedAvailable).not.toHaveBeenCalled();
  });

  it("falls back to the stock cache when the pharmacy software is unavailable", async () => {
    const store = makeStore();
    const result = await approveProforma({ store, provider: pharmacyDown, now: NOW }, "o1");
    expect(result).toEqual({ outcome: "approved", stockSource: "cache" });
    expect(store.getCachedAvailable).toHaveBeenCalledWith("m1", "2026-11");
  });

  it("reports lines the cache finds short", async () => {
    const store = makeStore({ getCachedAvailable: vi.fn().mockResolvedValue(1) });
    const result = await approveProforma({ store, provider: pharmacyDown, now: NOW }, "o1");
    expect(result).toEqual({
      outcome: "stock_changed",
      shortages: [{ medicineId: "m1", name: "Test A", quantity: 2, available: 1 }],
    });
    expect(store.markApproved).not.toHaveBeenCalled();
  });
});

describe("istMonth", () => {
  it("uses the IST calendar month", () => {
    expect(istMonth(new Date("2026-11-30T19:00:00Z"))).toBe("2026-12");
    expect(istMonth(new Date("2026-11-30T18:00:00Z"))).toBe("2026-11");
  });
});

describe("sumUnexpired", () => {
  it("counts batches expiring this month or later", () => {
    const batches = [batch("m", 4, "2026-11"), batch("m", 6, "2026-10"), batch("m", 1, "2027-01")];
    expect(sumUnexpired(batches, "2026-11")).toBe(5);
  });
});
