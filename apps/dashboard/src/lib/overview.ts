import "server-only";
import { ORDER_STATES } from "@minshospital/shared";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { bucketCounts, istDayStartUtc, OPEN_STATES, type BucketCounts } from "./overview-buckets";
import { DataError } from "./orders";

type Db = StaffSession["supabase"];

const OrderStateSchema = z.enum(ORDER_STATES);

export interface Overview extends BucketCounts {
  deliveredToday: number;
}

export async function getOverview(db: Db, now: Date = new Date()): Promise<Overview> {
  const [open, delivered] = await Promise.all([
    db
      .from("orders")
      .select("status")
      .in("status", [...OPEN_STATES])
      .limit(5000),
    db
      .from("order_events")
      .select("id", { count: "exact", head: true })
      .eq("to_state", "delivered")
      .gte("created_at", istDayStartUtc(now).toISOString()),
  ]);
  if (open.error) throw new DataError("overview_orders_failed");
  if (delivered.error) throw new DataError("overview_delivered_failed");

  const statuses = z.array(z.object({ status: OrderStateSchema })).parse(open.data);
  return {
    ...bucketCounts(statuses.map((row) => row.status)),
    deliveredToday: delivered.count ?? 0,
  };
}

const ActivitySchema = z.object({
  order_id: z.string().uuid(),
  from_state: OrderStateSchema.nullable(),
  to_state: OrderStateSchema,
  actor_role: z.string(),
  created_at: z.string(),
});

export type Activity = z.infer<typeof ActivitySchema>;

export async function listRecentActivity(db: Db, limit: number): Promise<Activity[]> {
  const { data, error } = await db
    .from("order_events")
    .select("order_id, from_state, to_state, actor_role, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new DataError("overview_activity_failed");
  return z.array(ActivitySchema).parse(data);
}
