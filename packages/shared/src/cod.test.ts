import { describe, expect, it, vi } from "vitest";
import { checkCodCollection, confirmCod, summarizeCodByRider, type CodStore } from "./cod.ts";

function makeStore(overrides: Partial<CodStore> = {}): CodStore {
  return {
    getOrderStatus: vi.fn().mockResolvedValue("payment_pending"),
    getInvoice: vi.fn().mockResolvedValue({
      totalPaise: 25000,
      matchesProforma: true,
      mismatchAcknowledged: false,
    }),
    ensureCodPayment: vi.fn().mockResolvedValue(undefined),
    markOrderCodConfirmed: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("confirmCod", () => {
  it("records a pending COD payment for the invoice total and moves the order on", async () => {
    const store = makeStore();
    expect(await confirmCod(store, "o1")).toBe("confirmed");
    expect(store.ensureCodPayment).toHaveBeenCalledWith("o1", 25000);
    expect(store.markOrderCodConfirmed).toHaveBeenCalledWith("o1");
  });

  it("does nothing on a repeated request", async () => {
    const store = makeStore({ getOrderStatus: vi.fn().mockResolvedValue("cod_confirmed") });
    expect(await confirmCod(store, "o1")).toBe("already_confirmed");
    expect(store.ensureCodPayment).not.toHaveBeenCalled();
    expect(store.markOrderCodConfirmed).not.toHaveBeenCalled();
  });

  it.each(["approved", "invoice_created", "paid", "delivered", null])(
    "rejects an order in state %s",
    async (status) => {
      const store = makeStore({ getOrderStatus: vi.fn().mockResolvedValue(status) });
      expect(await confirmCod(store, "o1")).toBe("order_not_payable");
      expect(store.markOrderCodConfirmed).not.toHaveBeenCalled();
    },
  );

  it("rejects an order without an invoice", async () => {
    const store = makeStore({ getInvoice: vi.fn().mockResolvedValue(null) });
    expect(await confirmCod(store, "o1")).toBe("no_invoice");
    expect(store.markOrderCodConfirmed).not.toHaveBeenCalled();
  });

  it("blocks confirmation while the invoice does not match the proforma", async () => {
    const store = makeStore({
      getInvoice: vi.fn().mockResolvedValue({
        totalPaise: 25000,
        matchesProforma: false,
        mismatchAcknowledged: false,
      }),
    });
    expect(await confirmCod(store, "o1")).toBe("invoice_mismatch");
    expect(store.ensureCodPayment).not.toHaveBeenCalled();
  });

  it("accepts a mismatch the pharmacist knowingly sent, charging the invoice total", async () => {
    const store = makeStore({
      getInvoice: vi.fn().mockResolvedValue({
        totalPaise: 26000,
        matchesProforma: false,
        mismatchAcknowledged: true,
      }),
    });
    expect(await confirmCod(store, "o1")).toBe("confirmed");
    expect(store.ensureCodPayment).toHaveBeenCalledWith("o1", 26000);
  });
});

describe("checkCodCollection", () => {
  it("accepts the exact amount", () => {
    expect(checkCodCollection(25000, 25000)).toEqual({ ok: true });
  });

  it("flags short and excess cash with the difference", () => {
    expect(checkCodCollection(25000, 24000)).toEqual({
      ok: false,
      reason: "short",
      differencePaise: 1000,
    });
    expect(checkCodCollection(25000, 26000)).toEqual({
      ok: false,
      reason: "excess",
      differencePaise: 1000,
    });
  });
});

describe("summarizeCodByRider", () => {
  it("totals expected and collected cash per rider", () => {
    const summary = summarizeCodByRider([
      { riderId: "r1", expectedPaise: 10000, collectedPaise: 10000 },
      { riderId: "r1", expectedPaise: 5000, collectedPaise: 4000 },
      { riderId: "r2", expectedPaise: 7000, collectedPaise: 7000 },
    ]);
    expect(summary).toEqual([
      {
        riderId: "r1",
        expectedPaise: 15000,
        collectedPaise: 14000,
        differencePaise: -1000,
        deliveries: 2,
      },
      {
        riderId: "r2",
        expectedPaise: 7000,
        collectedPaise: 7000,
        differencePaise: 0,
        deliveries: 1,
      },
    ]);
  });

  it("returns nothing for no deliveries", () => {
    expect(summarizeCodByRider([])).toEqual([]);
  });
});
