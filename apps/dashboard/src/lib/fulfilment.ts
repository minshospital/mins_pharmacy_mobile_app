import "server-only";
import { ORDER_STATES } from "@minshospital/shared";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { DataError } from "./orders";

type Db = StaffSession["supabase"];

const OrderStateSchema = z.enum(ORDER_STATES);

export const FULFILMENT_STATES = [
  "paid",
  "cod_confirmed",
  "packing",
  "out_for_delivery",
  "delivery_failed",
] as const;

const FulfilmentRowSchema = z.object({
  id: z.string().uuid(),
  status: OrderStateSchema,
  updated_at: z.string(),
  assigned_rider_id: z.string().uuid().nullable(),
  address: z.object({ pincode: z.string() }).nullable(),
});

export interface FulfilmentItem {
  id: string;
  status: z.infer<typeof OrderStateSchema>;
  updatedAt: string;
  riderId: string | null;
  pincode: string | null;
}

export async function listFulfilment(db: Db): Promise<FulfilmentItem[]> {
  const { data, error } = await db
    .from("orders")
    .select("id, status, updated_at, assigned_rider_id, address:addresses(pincode)")
    .in("status", [...FULFILMENT_STATES])
    .order("updated_at", { ascending: true })
    .limit(200);
  if (error) throw new DataError("fulfilment_query_failed");
  return z
    .array(FulfilmentRowSchema)
    .parse(data)
    .map((row) => ({
      id: row.id,
      status: row.status,
      updatedAt: row.updated_at,
      riderId: row.assigned_rider_id,
      pincode: row.address?.pincode ?? null,
    }));
}

const RiderSchema = z.object({ id: z.string().uuid(), full_name: z.string().nullable() });
export type Rider = z.infer<typeof RiderSchema>;

// Empty for roles that may not assign riders; the database decides.
export async function listRiders(db: Db): Promise<Rider[]> {
  const { data, error } = await db.rpc("list_riders");
  if (error) throw new DataError("list_riders_failed");
  return z.array(RiderSchema).parse(data);
}

export async function getAssignedRiderId(db: Db, orderId: string): Promise<string | null> {
  const { data, error } = await db
    .from("orders")
    .select("assigned_rider_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new DataError("order_query_failed");
  return z
    .string()
    .uuid()
    .nullable()
    .parse(data?.assigned_rider_id ?? null);
}

export async function getCodAmountDue(db: Db, orderId: string): Promise<number> {
  const { data, error } = await db.rpc("cod_amount_due", { p_order_id: orderId });
  if (error) throw new DataError("cod_amount_due_failed");
  return z.number().int().nonnegative().parse(Number(data));
}

const RiderOrderSchema = z.object({
  id: z.string().uuid(),
  status: OrderStateSchema,
  address: z
    .object({
      recipient_name: z.string(),
      phone: z.string(),
      line1: z.string(),
      line2: z.string().nullable(),
      landmark: z.string().nullable(),
      city: z.string(),
      pincode: z.string(),
    })
    .nullable(),
});
export type RiderOrder = z.infer<typeof RiderOrderSchema>;

export const RIDER_STATES = ["packing", "out_for_delivery"] as const;

// RLS limits a rider to the orders assigned to them.
export async function listRiderOrders(db: Db): Promise<RiderOrder[]> {
  const { data, error } = await db
    .from("orders")
    .select(
      "id, status, address:addresses(recipient_name, phone, line1, line2, landmark, city, pincode)",
    )
    .in("status", [...RIDER_STATES])
    .order("updated_at", { ascending: true });
  if (error) throw new DataError("rider_orders_query_failed");
  return z.array(RiderOrderSchema).parse(data);
}

export async function getRiderOrder(db: Db, orderId: string): Promise<RiderOrder | null> {
  const { data, error } = await db
    .from("orders")
    .select(
      "id, status, address:addresses(recipient_name, phone, line1, line2, landmark, city, pincode)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new DataError("rider_order_query_failed");
  return data ? RiderOrderSchema.parse(data) : null;
}

const ReconciliationRowSchema = z.object({
  rider_id: z.string().uuid(),
  rider_name: z.string().nullable(),
  day: z.string(),
  orders_count: z.coerce.number().int(),
  collected_paise: z.coerce.number().int(),
  handed_in_paise: z.coerce.number().int().nullable(),
});
export type ReconciliationRow = z.infer<typeof ReconciliationRowSchema>;

export async function getCodReconciliation(
  db: Db,
  from: string,
  to: string,
): Promise<ReconciliationRow[]> {
  const { data, error } = await db.rpc("cod_reconciliation", { p_from: from, p_to: to });
  if (error) throw new DataError("cod_reconciliation_failed");
  return z.array(ReconciliationRowSchema).parse(data);
}
