import { z } from "zod";
import { confirmCod, type CodStore } from "../../../packages/shared/src/index.ts";
import { serviceClient, userClient } from "../_shared/clients.ts";
import { json, serverError } from "../_shared/http.ts";

const BodySchema = z.object({ orderId: z.string().uuid() });

const REASON_MESSAGES = {
  order_not_payable: "This order is not ready for payment.",
  no_invoice: "The invoice for this order is not ready yet.",
  invoice_mismatch: "The invoice is being checked by the pharmacist. Please try again shortly.",
} as const;

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return json({ error: "Sign in first" }, 401);

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: "An order is required." }, 400);

  const asUser = userClient(authorization);
  const { data: authData, error: authError } = await asUser.auth.getUser();
  if (authError || !authData.user) return json({ error: "Sign in first" }, 401);

  const db = serviceClient();
  const store: CodStore = {
    // Read as the customer so row level security hides orders that belong to someone else.
    async getOrderStatus(orderId) {
      const { data, error } = await asUser
        .from("orders")
        .select("status")
        .eq("id", orderId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.status ?? null;
    },
    async getInvoice(orderId) {
      const { data, error } = await db
        .from("invoices")
        .select("total_paise, matches_proforma, mismatch_acknowledged_at")
        .eq("order_id", orderId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        totalPaise: Number(data.total_paise),
        matchesProforma: data.matches_proforma,
        mismatchAcknowledged: data.mismatch_acknowledged_at !== null,
      };
    },
    async ensureCodPayment(orderId, amountPaise) {
      const { data: existing, error: findError } = await db
        .from("payments")
        .select("id")
        .eq("order_id", orderId)
        .eq("method", "cod")
        .limit(1);
      if (findError) throw new Error(findError.message);
      if ((existing ?? []).length > 0) return;
      const { error } = await db
        .from("payments")
        .insert({ order_id: orderId, method: "cod", status: "pending", amount_paise: amountPaise });
      if (error) throw new Error(error.message);
    },
    async markOrderCodConfirmed(orderId) {
      const { error } = await asUser.rpc("transition_order", {
        p_order_id: orderId,
        p_to: "cod_confirmed",
      });
      if (error) throw new Error(error.message);
    },
  };

  try {
    const outcome = await confirmCod(store, body.data.orderId);
    if (outcome === "confirmed" || outcome === "already_confirmed") return json({ outcome });
    return json({ error: REASON_MESSAGES[outcome], reason: outcome }, 409);
  } catch (error) {
    return serverError("confirm-cod", error);
  }
});
