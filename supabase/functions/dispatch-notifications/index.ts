import { timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { z } from "zod";
import {
  dispatchNotifications,
  type NotificationStore,
  type OutboxItem,
  type PushSender,
  type PushTicket,
} from "../../../packages/shared/src/index.ts";
import { serviceClient } from "../_shared/clients.ts";
import { json, logError, requireEnv, serverError } from "../_shared/http.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_TIMEOUT_MS = 15_000;

function isServiceCaller(request: Request): boolean {
  const given = Buffer.from(request.headers.get("Authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${requireEnv("SUPABASE_SERVICE_ROLE_KEY")}`);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

const ExpoResponseSchema = z.object({
  data: z.array(
    z.union([
      z.object({ status: z.literal("ok") }),
      z.object({
        status: z.literal("error"),
        message: z.string(),
        details: z.object({ error: z.string().optional() }).optional(),
      }),
    ]),
  ),
});

const expoSender: PushSender = {
  async send(messages) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    // Optional: only needed if enhanced push security is turned on for the Expo project.
    const accessToken = Deno.env.get("EXPO_ACCESS_TOKEN");
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(EXPO_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Expo push returned ${response.status}`);

    const parsed = ExpoResponseSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error("Unexpected Expo push response");
    return parsed.data.data.map((ticket): PushTicket =>
      ticket.status === "ok"
        ? { status: "ok" }
        : { status: "error", code: ticket.details?.error, message: ticket.message },
    );
  },
};

const ClaimedRowSchema = z.object({
  id: z.string(),
  order_id: z.string(),
  customer_id: z.string(),
  to_state: z.string(),
  attempts: z.number().int(),
});

Deno.serve(async (request) => {
  // Called every minute by pg_cron with the service role key, never by app users.
  if (!isServiceCaller(request)) return json({ error: "Not allowed" }, 403);

  const db = serviceClient();

  async function finish(id: string, fields: Record<string, unknown>): Promise<void> {
    const { error } = await db.from("notification_outbox").update(fields).eq("id", id);
    if (error) throw new Error(error.message);
  }

  const store: NotificationStore = {
    async claim(limit): Promise<OutboxItem[]> {
      const { data, error } = await db.rpc("claim_notifications", { p_limit: limit });
      if (error) throw new Error(error.message);
      return z
        .array(ClaimedRowSchema)
        .parse(data)
        .map((row) => ({
          id: row.id,
          orderId: row.order_id,
          customerId: row.customer_id,
          toState: row.to_state,
          attempts: row.attempts,
        }));
    },
    async tokensFor(customerIds) {
      const { data, error } = await db
        .from("push_tokens")
        .select("token, user_id")
        .in("user_id", customerIds);
      if (error) throw new Error(error.message);
      const byCustomer = new Map<string, string[]>();
      for (const row of data ?? []) {
        byCustomer.set(row.user_id, [...(byCustomer.get(row.user_id) ?? []), row.token]);
      }
      return byCustomer;
    },
    markSent: (id) =>
      finish(id, { status: "sent", finished_at: new Date().toISOString(), last_error: null }),
    markSkipped: (id, reason) =>
      finish(id, { status: "skipped", finished_at: new Date().toISOString(), last_error: reason }),
    markFailed: (id, error, retryAt) =>
      finish(
        id,
        retryAt
          ? { status: "pending", next_attempt_at: retryAt.toISOString(), last_error: error }
          : { status: "failed", finished_at: new Date().toISOString(), last_error: error },
      ),
    async removeTokens(tokens) {
      const { error } = await db.from("push_tokens").delete().in("token", tokens);
      if (error) throw new Error(error.message);
    },
  };

  try {
    const summary = await dispatchNotifications({ store, sender: expoSender });
    if (summary.failed > 0) logError("dispatch-notifications", `${summary.failed} failed`);
    // Counts only: tokens and order details never go in the log or the response.
    return json(summary);
  } catch (error) {
    return serverError("dispatch-notifications", error);
  }
});
