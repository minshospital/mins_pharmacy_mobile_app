import { z } from "zod";

const PublicEnvSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(1),
});

export type SupabaseEnv = z.infer<typeof PublicEnvSchema>;

// Read lazily so a missing variable fails the request with a clear message, not the build.
export function supabaseEnv(): SupabaseEnv {
  const parsed = PublicEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY. See apps/dashboard/.env.example.");
  }
  return parsed.data;
}
