import type { PharmacyProvider } from "./pharmacy-provider.ts";
import type { Medicine, Stock } from "./schemas.ts";

// Ports keep this logic testable. The Edge Function supplies the Supabase-backed version.
export interface StockSyncStore {
  upsertMedicines(medicines: Medicine[]): Promise<void>;
  replaceStock(medicineId: string, stock: Stock[]): Promise<void>;
  // Request id, operation, outcome and timing only. Never patient data.
  logSync(entry: {
    requestId: string;
    operation: string;
    ok: boolean;
    durationMs: number;
  }): Promise<void>;
}

export interface StockSyncSummary {
  medicines: number;
  failedMedicines: number;
  catalogueError: string | null;
}

// Assumes an empty search lists the whole catalogue. Revisit once the real pharmacy API is known.
export async function syncStock(
  deps: { provider: PharmacyProvider; store: StockSyncStore; now?: () => number },
  requestId: string,
): Promise<StockSyncSummary> {
  const { provider, store } = deps;
  const now = deps.now ?? Date.now;

  const startedCatalogue = now();
  const catalogue = await provider.searchMedicines("");
  await store.logSync({
    requestId,
    operation: "search_medicines",
    ok: catalogue.ok,
    durationMs: now() - startedCatalogue,
  });
  if (!catalogue.ok) {
    return { medicines: 0, failedMedicines: 0, catalogueError: catalogue.error.message };
  }

  await store.upsertMedicines(catalogue.value);

  let failed = 0;
  for (const medicine of catalogue.value) {
    const started = now();
    const stock = await provider.getStock(medicine.id);
    await store.logSync({
      requestId,
      operation: "get_stock",
      ok: stock.ok,
      durationMs: now() - started,
    });
    if (stock.ok) {
      await store.replaceStock(medicine.id, stock.value);
    } else {
      // Keep the last known stock for this medicine rather than wiping it on a failed read.
      failed += 1;
    }
  }

  return { medicines: catalogue.value.length, failedMedicines: failed, catalogueError: null };
}
