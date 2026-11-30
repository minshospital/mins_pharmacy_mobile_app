import "server-only";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { istDayBounds, pageRange, type AccessLogFilters } from "./access-log-filters";
import { DataError } from "./orders";

type Db = StaffSession["supabase"];

const ProfileSchema = z.object({ full_name: z.string().nullable(), role: z.string() });

const AccessLogRowSchema = z.object({
  id: z.string().uuid(),
  viewed_at: z.string(),
  viewer_id: z.string().uuid(),
  viewer: ProfileSchema.nullable(),
  prescription: z.object({ order_id: z.string().uuid() }).nullable(),
});

export interface AccessLogEntry {
  id: string;
  viewedAt: string;
  viewerId: string;
  viewerName: string | null;
  viewerRole: string | null;
  orderId: string | null;
}

export interface AccessLogPage {
  entries: AccessLogEntry[];
  total: number;
}

// Readable by admins only (prescription_access_log_select_admin).
export async function listAccessLog(db: Db, filters: AccessLogFilters): Promise<AccessLogPage> {
  const { start, end } = istDayBounds(filters);
  const { from, to } = pageRange(filters.page);

  let query = db
    .from("prescription_access_log")
    .select(
      "id, viewed_at, viewer_id, viewer:profiles!viewer_id(full_name, role), prescription:prescriptions(order_id)",
      { count: "exact" },
    )
    .order("viewed_at", { ascending: false })
    .range(from, to);
  if (start) query = query.gte("viewed_at", start);
  if (end) query = query.lt("viewed_at", end);
  if (filters.viewerId) query = query.eq("viewer_id", filters.viewerId);

  const { data, error, count } = await query;
  if (error) throw new DataError("access_log_query_failed");
  const rows = z.array(AccessLogRowSchema).safeParse(data);
  if (!rows.success) throw new DataError("access_log_shape_invalid");

  return {
    total: count ?? 0,
    entries: rows.data.map((row) => ({
      id: row.id,
      viewedAt: row.viewed_at,
      viewerId: row.viewer_id,
      viewerName: row.viewer?.full_name ?? null,
      viewerRole: row.viewer?.role ?? null,
      orderId: row.prescription?.order_id ?? null,
    })),
  };
}
