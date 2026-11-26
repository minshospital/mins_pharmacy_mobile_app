import { z } from "zod";
import {
  approveProforma,
  approveProformaMessage,
  type ApproveProformaStore,
} from "../../../packages/shared/src/index.ts";
import { serviceClient, userClient } from "../_shared/clients.ts";
import { json, serverError } from "../_shared/http.ts";
import { createPharmacyProvider } from "../_shared/provider.ts";

const BodySchema = z.object({ orderId: z.string().uuid() });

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
  const store: ApproveProformaStore = {
    // Order and proforma reads run as the customer so row level security hides other orders.
    async getOrderStatus(orderId) {
      const { data, error } = await asUser
        .from("orders")
        .select("status")
        .eq("id", orderId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.status ?? null;
    },
    async getChargedLines(orderId) {
      const { data: proforma, error: proformaError } = await asUser
        .from("proformas")
        .select("id")
        .eq("order_id", orderId)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (proformaError) throw new Error(proformaError.message);
      if (!proforma) return [];
      const { data, error } = await asUser
        .from("proforma_lines")
        .select("medicine_id, name, quantity")
        .eq("proforma_id", proforma.id)
        .eq("in_stock", true);
      if (error) throw new Error(error.message);
      return data.map((line) => ({
        medicineId: line.medicine_id,
        name: line.name,
        quantity: line.quantity,
      }));
    },
    // Customers cannot read the stock cache, so this read uses the service role.
    async getCachedAvailable(medicineId, currentMonth) {
      const { data, error } = await db
        .from("stock_cache")
        .select("quantity")
        .eq("medicine_id", medicineId)
        .gte("expiry", currentMonth);
      if (error) throw new Error(error.message);
      return data.reduce((total, row) => total + Number(row.quantity), 0);
    },
    // Runs as the customer so order_events records them as the approver.
    async markApproved(orderId) {
      const { error } = await asUser.rpc("transition_order", {
        p_order_id: orderId,
        p_to: "approved",
      });
      if (error) throw new Error(error.message);
    },
  };

  try {
    const result = await approveProforma(
      { store, provider: createPharmacyProvider(db) },
      body.data.orderId,
    );
    if (result.outcome === "approved" || result.outcome === "already_approved") {
      return json(result);
    }
    return json({ ...result, error: approveProformaMessage(result.outcome) }, 409);
  } catch (error) {
    return serverError("approve-proforma", error);
  }
});
