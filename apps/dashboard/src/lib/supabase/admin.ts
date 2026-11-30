import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { supabaseEnv } from "../env";

const ServiceKeySchema = z.object({ SUPABASE_SERVICE_ROLE_KEY: z.string().min(1) });

// Bypasses RLS. Use only after a permission check has passed, for signing storage URLs
// or creating staff logins (admin only). See CLAUDE.md.
export function createAdminClient() {
  const { SUPABASE_URL } = supabaseEnv();
  const parsed = ServiceKeySchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY. See apps/dashboard/.env.example.");
  }
  return createClient(SUPABASE_URL, parsed.data.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
