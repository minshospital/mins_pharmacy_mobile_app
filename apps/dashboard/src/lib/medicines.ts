import "server-only";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { DataError } from "./orders";
import { currentIstMonth, summariseStock, type StockSummary } from "./stock-summary";

type Db = StaffSession["supabase"];

const SEARCH_LIMIT = 20;

const ScheduleSchema = z.enum(["OTC", "H", "H1", "X"]);

const MedicineRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  mrp_paise: z.number().int(),
  gst_rate_percent: z.coerce.number(),
  schedule: ScheduleSchema,
  stock_cache: z.array(z.object({ quantity: z.number().int(), expiry: z.string() })),
});

export interface MedicineOption extends StockSummary {
  id: string;
  name: string;
  schedule: Exclude<z.infer<typeof ScheduleSchema>, "X">;
  mrpPaise: number;
  gstRatePercent: number;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

// Schedule X is never offered, so it cannot reach a proforma by accident.
export async function searchMedicines(db: Db, query: string): Promise<MedicineOption[]> {
  const { data, error } = await db
    .from("medicines_cache")
    .select("id, name, mrp_paise, gst_rate_percent, schedule, stock_cache(quantity, expiry)")
    .ilike("name", `%${escapeLike(query)}%`)
    .neq("schedule", "X")
    .order("name")
    .limit(SEARCH_LIMIT);
  if (error) throw new DataError("medicine_search_failed");

  const month = currentIstMonth();
  return z
    .array(MedicineRowSchema)
    .parse(data)
    .flatMap((row) =>
      row.schedule === "X"
        ? []
        : [
            {
              id: row.id,
              name: row.name,
              schedule: row.schedule,
              mrpPaise: row.mrp_paise,
              gstRatePercent: row.gst_rate_percent,
              ...summariseStock(row.stock_cache, month),
            },
          ],
    );
}

export async function getDeliveryFeePaise(db: Db): Promise<number> {
  const { data, error } = await db
    .from("settings")
    .select("value")
    .eq("key", "delivery_fee_paise")
    .maybeSingle();
  if (error) throw new DataError("settings_query_failed");
  const fee = z.number().int().nonnegative().safeParse(data?.value);
  return fee.success ? fee.data : 0;
}

const PreviousProformaSchema = z.object({
  version: z.number().int(),
  total_paise: z.number().int(),
  proforma_lines: z.array(
    z.object({
      medicine_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      in_stock: z.boolean(),
      substitute_for: z.string().nullable(),
    }),
  ),
});

export type PreviousProforma = z.infer<typeof PreviousProformaSchema>;

export async function getLatestProforma(db: Db, orderId: string): Promise<PreviousProforma | null> {
  const { data, error } = await db
    .from("proformas")
    .select(
      "version, total_paise, proforma_lines(medicine_id, name, quantity, in_stock, substitute_for)",
    )
    .eq("order_id", orderId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new DataError("proforma_query_failed");
  return data ? PreviousProformaSchema.parse(data) : null;
}
