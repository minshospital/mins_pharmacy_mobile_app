export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

// The function log is the only place technical detail goes. Callers never see it.
export function logError(context: string, detail: string): void {
  // eslint-disable-next-line no-console -- Edge Functions have no other log channel
  console.error(`${context}: ${detail}`);
}

export function serverError(context: string, error: unknown): Response {
  logError(context, error instanceof Error ? error.message : "unknown error");
  return json({ error: "Something went wrong. Please try again." }, 500);
}
