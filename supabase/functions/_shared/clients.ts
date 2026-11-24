import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./http.ts";

// Service role: server only, bypasses RLS. Never expose this client's key.
export function serviceClient(): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

// Acts as the caller, so RLS and transition_order see the real user.
export function userClient(authorization: string): SupabaseClient {
  return createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
}
