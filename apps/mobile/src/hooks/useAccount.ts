import { useCallback, useEffect, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { unregisterThisDevice } from "./usePushNotifications";

export type AccountView = { name: string | null; email: string | null };

async function deleteErrorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await (error.context as Response).json().catch(() => null);
    const message = (body as { error?: unknown } | null)?.error;
    if (typeof message === "string") return message;
  }
  return "We could not delete your account. Check your connection and try again.";
}

export function useAccount() {
  const [account, setAccount] = useState<AccountView>({ name: null, email: null });
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const refresh = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data, error: err } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (err) setError("We could not load your profile.");
    setAccount({
      name: data?.full_name ?? null,
      email: auth.user.email ?? null,
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function signOut() {
    setSigningOut(true);
    await unregisterThisDevice();
    const { error: err } = await supabase.auth.signOut();
    setSigningOut(false);
    if (err) setError("We could not log you out. Please try again.");
  }

  async function deleteAccount() {
    setDeleting(true);
    setError(null);
    const { error: invokeError } = await supabase.functions.invoke("delete-account");
    if (invokeError) {
      setError(await deleteErrorMessage(invokeError));
      setDeleting(false);
      return;
    }
    // The login is closed on the server, so only this phone's saved session is left to clear.
    await supabase.auth.signOut({ scope: "local" });
    setDeleting(false);
  }

  return { account, error, signingOut, deleting, signOut, deleteAccount };
}
