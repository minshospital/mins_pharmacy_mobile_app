import { timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import {
  syncStock,
  type Medicine,
  type Stock,
  type StockSyncStore,
} from "../../../packages/shared/src/index.ts";
import { serviceClient } from "../_shared/clients.ts";
import { json, requireEnv, serverError } from "../_shared/http.ts";
import { createPharmacyProvider } from "../_shared/provider.ts";

function isServiceCaller(request: Request): boolean {
  const given = Buffer.from(request.headers.get("Authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${requireEnv("SUPABASE_SERVICE_ROLE_KEY")}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

Deno.serve(async (request) => {
  // Called on a schedule with the service role key, never by app users.
  if (!isServiceCaller(request)) return json({ error: "Not allowed" }, 403);

  const db = serviceClient();
  const store: StockSyncStore = {
    async upsertMedicines(medicines: Medicine[]) {
      const rows = medicines.map((m) => ({
        id: m.id,
        name: m.name,
        mrp_paise: m.mrpPaise,
        gst_rate_percent: m.gstRatePercent,
        schedule: m.schedule,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await db.from("medicines_cache").upsert(rows);
      if (error) throw new Error(error.message);
    },
    async replaceStock(medicineId: string, stock: Stock[]) {
      const rows = stock.map((s) => ({
        medicine_id: s.medicineId,
        batch: s.batch,
        quantity: s.quantity,
        expiry: s.expiry,
        updated_at: new Date().toISOString(),
      }));
      const removed = await db.from("stock_cache").delete().eq("medicine_id", medicineId);
      if (removed.error) throw new Error(removed.error.message);
      if (rows.length === 0) return;
      const { error } = await db.from("stock_cache").insert(rows);
      if (error) throw new Error(error.message);
    },
    async logSync(entry) {
      const { error } = await db.from("pharmacy_sync_log").insert({
        request_id: entry.requestId,
        operation: entry.operation,
        status: entry.ok ? "ok" : "error",
        duration_ms: entry.durationMs,
      });
      if (error) throw new Error(error.message);
    },
  };

  try {
    const summary = await syncStock(
      { provider: createPharmacyProvider(db), store },
      crypto.randomUUID(),
    );
    if (summary.catalogueError) {
      return json({ error: "The pharmacy system could not be reached." }, 503);
    }
    return json(summary);
  } catch (error) {
    return serverError("sync-stock", error);
  }
});
