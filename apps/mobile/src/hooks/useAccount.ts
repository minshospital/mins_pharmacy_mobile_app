import { useCallback, useEffect, useState } from "react";
import { formatIndianPhone } from "../lib/phone";
import { supabase } from "../lib/supabase";

export type AccountView = { name: string | null; phone: string | null };

export function useAccount() {
  const [account, setAccount] = useState<AccountView>({ name: null, phone: null });
  const [error, setError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const refresh = useCallback(async () => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data, error: err } = await supabase
      .from("profiles")
      .select("full_name, phone")
      .eq("id", auth.user.id)
      .maybeSingle();
    if (err) setError("We could not load your profile.");
    setAccount({
      name: data?.full_name ?? null,
      phone: formatIndianPhone(data?.phone ?? auth.user.phone ?? null),
    });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function signOut() {
    setSigningOut(true);
    const { error: err } = await supabase.auth.signOut();
    setSigningOut(false);
    if (err) setError("We could not log you out. Please try again.");
  }

  return { account, error, signingOut, signOut };
}
