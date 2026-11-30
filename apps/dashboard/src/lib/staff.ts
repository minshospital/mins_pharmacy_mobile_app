import "server-only";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { DataError } from "./orders";
import { STAFF_ROLES } from "./roles";

type Db = StaffSession["supabase"];

const StaffRowSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().nullable(),
  role: z.enum(STAFF_ROLES),
  must_change_password: z.boolean(),
  created_at: z.string(),
});
export type StaffMember = z.infer<typeof StaffRowSchema>;

export async function listStaff(db: Db): Promise<StaffMember[]> {
  const { data, error } = await db
    .from("profiles")
    .select("id, full_name, role, must_change_password, created_at")
    .neq("role", "customer")
    .order("role")
    .order("full_name");
  if (error) throw new DataError("staff_query_failed");
  const rows = z.array(StaffRowSchema).safeParse(data);
  if (!rows.success) throw new DataError("staff_shape_invalid");
  return rows.data;
}
