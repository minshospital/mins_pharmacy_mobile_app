import "server-only";
import { redirect } from "next/navigation";
import { createUserClient } from "./supabase/server";
import { checkRole, type StaffRole } from "./roles";
import { logServerError } from "./log";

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

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  // A failed read (e.g. an unapplied migration) must not look like "not a staff account".
  if (error) {
    logServerError("requireStaff.profile", error.code ?? "unknown");
    throw new Error("Could not load your staff profile. Please try again.");
  }

  const check = checkRole(profile?.role, allowed);
  if (!check.ok) redirect(check.reason === "not_staff" ? "/login?error=not_staff" : "/forbidden");

  return {
    userId: user.id,
    role: check.role,
    mustChangePassword: profile?.must_change_password === true,
    supabase,
  };
}
