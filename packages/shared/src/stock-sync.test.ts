import { describe, expect, it } from "vitest";
import { MockPharmacyProvider } from "./mock-pharmacy-provider.ts";
import type { PharmacyProvider } from "./pharmacy-provider.ts";
import type { Medicine, Stock } from "./schemas.ts";
import { syncStock, type StockSyncStore } from "./stock-sync.ts";

class FakeStore implements StockSyncStore {
  medicines: Medicine[] = [];
  stock = new Map<string, Stock[]>();
  logs: { operation: string; ok: boolean }[] = [];

  async upsertMedicines(medicines: Medicine[]): Promise<void> {
    this.medicines = medicines;
  }
  async replaceStock(medicineId: string, stock: Stock[]): Promise<void> {
    this.stock.set(medicineId, stock);
  }
  async logSync(entry: { operation: string; ok: boolean }): Promise<void> {
    this.logs.push({ operation: entry.operation, ok: entry.ok });
  }
}

describe("syncStock", () => {
  it("caches medicines and their stock and logs every call", async () => {
    const store = new FakeStore();
    const summary = await syncStock({ provider: new MockPharmacyProvider(), store }, "req-1");
    expect(summary).toEqual({ medicines: 2, failedMedicines: 0, catalogueError: null });
    expect(store.stock.get("med-1")?.[0]?.quantity).toBe(50);
    expect(store.logs).toHaveLength(3);
    expect(store.logs.every((l) => l.ok)).toBe(true);
  });

  it("stops with a clear message and a logged error when the pharmacy is down", async () => {
    const store = new FakeStore();
    const provider = new MockPharmacyProvider({ unavailable: true });
    const summary = await syncStock({ provider, store }, "req-2");
    expect(summary.catalogueError).toBe("Pharmacy system is not reachable");
    expect(store.medicines).toHaveLength(0);
    expect(store.logs).toEqual([{ operation: "search_medicines", ok: false }]);
  });

  it("keeps old stock for a medicine whose read fails and carries on with the rest", async () => {
    const store = new FakeStore();
    store.stock.set("med-2", [
      { medicineId: "med-2", quantity: 9, batch: "OLD", expiry: "2027-01" },
    ]);
    const healthy = new MockPharmacyProvider();
    const flaky: PharmacyProvider = {
      searchMedicines: (q) => healthy.searchMedicines(q),
      getInvoice: (n) => healthy.getInvoice(n),
      getInvoicePdf: (n) => healthy.getInvoicePdf(n),
      getStock: async (id) =>
        id === "med-2"
          ? { ok: false, error: { code: "unavailable", message: "timeout" } }
          : healthy.getStock(id),
    };
    const summary = await syncStock({ provider: flaky, store }, "req-3");
    expect(summary).toMatchObject({ medicines: 2, failedMedicines: 1 });
    expect(store.stock.get("med-2")?.[0]?.batch).toBe("OLD");
    expect(store.stock.get("med-1")?.[0]?.batch).toBe("B100");
  });
});
