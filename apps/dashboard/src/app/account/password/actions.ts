"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { PasswordSchema as AuthPasswordSchema } from "@minshospital/shared/schemas";
import { requireStaff } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { logServerError } from "@/lib/log";

export interface PasswordState {
  error?: string;
}

const PasswordSchema = z
  .object({
    password: AuthPasswordSchema.min(12, "Use at least 12 characters"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match" });

export async function changePassword(
  _prev: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const { supabase } = await requireStaff(STAFF_ROLES);
  const parsed = PasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the password." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logServerError("account.updatePassword", error.code ?? "unknown");
    return {
      error:
        error.code === "same_password"
          ? "Choose a password different from the temporary one."
          : "Could not change the password. Please try again.",
    };
  }

  const { error: flagError } = await supabase.rpc("clear_password_change_flag");
  if (flagError) {
    logServerError("account.clearFlag", flagError.code ?? "unknown");
    return { error: "Password changed, but we could not finish. Please try again." };
  }

  redirect("/");
}
