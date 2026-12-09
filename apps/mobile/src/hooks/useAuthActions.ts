import { useState } from "react";
import {
  EmailSchema,
  OtpCodeSchema,
  PasswordSchema,
  SignInSchema,
  SignUpSchema,
} from "@minshospital/shared/schemas";
import { authErrorMessage } from "../lib/auth-errors";
import { supabase } from "../lib/supabase";

export type AuthResult = { ok: true } | { ok: false; needsVerification?: true };

const FAILED: AuthResult = { ok: false };

export function useAuthActions() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attempt(action: () => Promise<AuthResult>): Promise<AuthResult> {
    setBusy(true);
    setError(null);
    const result = await action();
    setBusy(false);
    return result;
  }

  function fail(message: string): AuthResult {
    setError(message);
    return FAILED;
  }

  function signUp(input: { fullName: string; email: string; password: string }) {
    return attempt(async () => {
      const parsed = SignUpSchema.safeParse(input);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your details.");
      const { data, error: err } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { data: { full_name: parsed.data.fullName } },
      });
      if (err) {
        return fail(
          authErrorMessage(err.code, "We could not create your account. Please try again."),
        );
      }
      // Supabase hides existing confirmed accounts by returning a user with no identities.
      if (data.user?.identities?.length === 0) {
        return fail(authErrorMessage("user_already_exists", ""));
      }
      return { ok: true };
    });
  }

  function confirmSignUp(email: string, code: string) {
    return attempt(async () => {
      const parsedCode = OtpCodeSchema.safeParse(code);
      if (!parsedCode.success)
        return fail(parsedCode.error.issues[0]?.message ?? "Enter the code.");
      const { error: err } = await supabase.auth.verifyOtp({
        email,
        token: parsedCode.data,
        type: "signup",
      });
      if (err)
        return fail(authErrorMessage(err.code, "We could not verify the code. Please try again."));
      return { ok: true };
    });
  }

  function resendSignUpCode(email: string) {
    return attempt(async () => {
      const { error: err } = await supabase.auth.resend({ type: "signup", email });
      if (err)
        return fail(authErrorMessage(err.code, "We could not resend the code. Please try again."));
      return { ok: true };
    });
  }

  function signIn(input: { email: string; password: string }) {
    return attempt(async () => {
      const parsed = SignInSchema.safeParse(input);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check your details.");
      const { error: err } = await supabase.auth.signInWithPassword(parsed.data);
      if (!err) return { ok: true };
      if (err.code === "email_not_confirmed") return { ok: false, needsVerification: true };
      return fail(authErrorMessage(err.code, "We could not log you in. Please try again."));
    });
  }

  function requestReset(email: string) {
    return attempt(async () => {
      const parsed = EmailSchema.safeParse(email);
      if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Enter your email.");
      const { error: err } = await supabase.auth.resetPasswordForEmail(parsed.data);
      if (err)
        return fail(authErrorMessage(err.code, "We could not send the code. Please try again."));
      return { ok: true };
    });
  }

  // A correct recovery code signs the person in, so a failed password change signs them out again.
  function confirmReset(input: { email: string; code: string; newPassword: string }) {
    return attempt(async () => {
      const parsedCode = OtpCodeSchema.safeParse(input.code);
      if (!parsedCode.success)
        return fail(parsedCode.error.issues[0]?.message ?? "Enter the code.");
      const parsedPassword = PasswordSchema.safeParse(input.newPassword);
      if (!parsedPassword.success) {
        return fail(parsedPassword.error.issues[0]?.message ?? "Choose a stronger password.");
      }
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: input.email,
        token: parsedCode.data,
        type: "recovery",
      });
      if (verifyErr) {
        return fail(
          authErrorMessage(verifyErr.code, "We could not verify the code. Please try again."),
        );
      }
      const { error: updateErr } = await supabase.auth.updateUser({
        password: parsedPassword.data,
      });
      if (updateErr) {
        await supabase.auth.signOut();
        return fail(
          authErrorMessage(
            updateErr.code,
            "We could not change your password. Please start again.",
          ),
        );
      }
      return { ok: true };
    });
  }

  return {
    busy,
    error,
    clearError: () => setError(null),
    signUp,
    confirmSignUp,
    resendSignUpCode,
    signIn,
    requestReset,
    confirmReset,
  };
}
