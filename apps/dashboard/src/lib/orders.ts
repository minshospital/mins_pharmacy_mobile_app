import "server-only";
import { ORDER_STATES } from "@minshospital/shared";
import { z } from "zod";
import type { StaffSession } from "./auth";

type Db = StaffSession["supabase"];

const OrderStateSchema = z.enum(ORDER_STATES);

export const QUEUE_STATES = [
  "prescription_submitted",
  "under_review",
  "proforma_rejected",
  "needs_clarification",
] as const;

const QueueRowSchema = z.object({
  id: z.string().uuid(),
  status: OrderStateSchema,
  created_at: z.string(),
  address: z.object({ pincode: z.string() }).nullable(),
  prescriptions: z.array(z.object({ count: z.number() })),
});

export interface QueueItem {
  id: string;
  status: z.infer<typeof OrderStateSchema>;
  createdAt: string;
  pincode: string | null;
  photoCount: number;
}

export class DataError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "DataError";
  }
}

export async function listQueue(db: Db): Promise<QueueItem[]> {
  const { data, error } = await db
    .from("orders")
    .select("id, status, created_at, address:addresses(pincode), prescriptions(count)")
    .in("status", [...QUEUE_STATES])
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new DataError("queue_query_failed");

  return z
    .array(QueueRowSchema)
    .parse(data)
    .map((row) => ({
      id: row.id,
      status: row.status,
      createdAt: row.created_at,
      pincode: row.address?.pincode ?? null,
      photoCount: row.prescriptions[0]?.count ?? 0,
    }));
}

const OrderDetailSchema = z.object({
  id: z.string().uuid(),
  status: OrderStateSchema,
  created_at: z.string(),
  address: z
    .object({
      recipient_name: z.string(),
      line1: z.string(),
      line2: z.string().nullable(),
      landmark: z.string().nullable(),
      city: z.string(),
      state: z.string(),
      pincode: z.string(),
    })
    .nullable(),
  prescriptions: z.array(z.object({ id: z.string().uuid(), created_at: z.string() })),
  order_events: z.array(
    z.object({
      from_state: OrderStateSchema.nullable(),
      to_state: OrderStateSchema,
      actor_role: z.string(),
      reason: z.string().nullable(),
      created_at: z.string(),
    }),
  ),
});

export type OrderDetail = z.infer<typeof OrderDetailSchema>;

export async function getOrderDetail(db: Db, orderId: string): Promise<OrderDetail | null> {
  const { data, error } = await db
    .from("orders")
    .select(
      `id, status, created_at,
       address:addresses(recipient_name, line1, line2, landmark, city, state, pincode),
       prescriptions(id, created_at),
       order_events(from_state, to_state, actor_role, reason, created_at)`,
    )
    .eq("id", orderId)
    .order("created_at", { referencedTable: "prescriptions", ascending: true })
    .order("created_at", { referencedTable: "order_events", ascending: true })
    .maybeSingle();
  if (error) throw new DataError("order_query_failed");
  return data ? OrderDetailSchema.parse(data) : null;
}

export async function getOrderStatus(db: Db, orderId: string) {
  const { data, error } = await db.from("orders").select("status").eq("id", orderId).maybeSingle();
  if (error) throw new DataError("order_query_failed");
  return data ? OrderStateSchema.parse(data.status) : null;
}

export async function countQueue(db: Db): Promise<number> {
  const { count, error } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .in("status", [...QUEUE_STATES]);
  if (error) throw new DataError("queue_count_failed");
  return count ?? 0;
}
