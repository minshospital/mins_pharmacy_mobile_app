"use server";

import { adminErrorMessage, CreateStaffSchema, SetRoleSchema } from "@minshospital/shared";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { createAdminClient } from "@/lib/supabase/admin";

export interface StaffFormState {
  error?: string;
  notice?: string;
}

// Creating a login needs the service role. The role itself is then set through
// admin_onboard_staff as the signed-in admin, so the database still makes the role check.
export async function createStaffAction(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const { supabase } = await requireStaff(["admin"]);
  const parsed = CreateStaffSchema.safeParse({
    email: formData.get("email"),
    fullName: formData.get("fullName"),
    role: formData.get("role"),
    temporaryPassword: formData.get("temporaryPassword"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  }
  const input = parsed.data;

  const { data, error } = await createAdminClient().auth.admin.createUser({
    email: input.email,
    password: input.temporaryPassword,
    email_confirm: true,
  });
  if (error || !data.user) {
    const code = error?.code === "email_exists" ? "email_taken" : (error?.code ?? "no_user");
    logServerError("staff.createUser", code);
    return { error: adminErrorMessage(code) };
  }

  const { error: onboardError } = await supabase.rpc("admin_onboard_staff", {
    p_user_id: data.user.id,
    p_full_name: input.fullName,
    p_role: input.role,
  });
  if (onboardError) {
    logServerError("staff.onboard", onboardError.message);
    // Remove the half-created login so it cannot be used as a customer account.
    const { error: deleteError } = await createAdminClient().auth.admin.deleteUser(data.user.id);
    if (deleteError) logServerError("staff.rollbackUser", deleteError.code ?? "unknown");
    return { error: adminErrorMessage(onboardError.message) };
  }

  revalidatePath("/admin/staff");
  return {
    notice: `${input.fullName} can now sign in. Share the temporary password privately; they must change it at first sign-in.`,
  };
}

export async function changeRoleAction(
  _prev: StaffFormState,
  formData: FormData,
): Promise<StaffFormState> {
  const { supabase } = await requireStaff(["admin"]);
  const parsed = SetRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: "Choose a valid role." };

  const { error } = await supabase.rpc("admin_set_staff_role", {
    p_user_id: parsed.data.userId,
    p_role: parsed.data.role,
  });
  if (error) {
    logServerError("staff.setRole", error.message);
    return { error: adminErrorMessage(error.message) };
  }

  revalidatePath("/admin/staff");
  return {
    notice: parsed.data.role === "customer" ? "Removed from staff." : "Role updated.",
  };
}
