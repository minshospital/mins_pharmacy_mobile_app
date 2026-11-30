import "server-only";
import { redirect } from "next/navigation";
import { createUserClient } from "./supabase/server";
import { checkRole, type StaffRole } from "./roles";

export interface StaffSession {
  userId: string;
  role: StaffRole;
  mustChangePassword: boolean;
  supabase: Awaited<ReturnType<typeof createUserClient>>;
}

// Every page and server action calls this. The UI hiding a button is never the only check.
export async function requireStaff(allowed: readonly StaffRole[]): Promise<StaffSession> {
  const supabase = await createUserClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  const check = checkRole(profile?.role, allowed);
  if (!check.ok) redirect(check.reason === "not_staff" ? "/login?error=not_staff" : "/forbidden");

  return {
    userId: user.id,
    role: check.role,
    mustChangePassword: profile?.must_change_password === true,
    supabase,
  };
}
