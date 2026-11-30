import { z } from "zod";
import {
  InvoiceSchema,
  linkInvoice,
  ManualInvoiceProvider,
  type Invoice,
  type InvoiceLinkStore,
  type PharmacyProvider,
  type ProformaTotals,
} from "../../../packages/shared/src/index.ts";
import { serviceClient, userClient } from "../_shared/clients.ts";
import { json, logError, serverError } from "../_shared/http.ts";
import { createPharmacyProvider } from "../_shared/provider.ts";

// `invoice` is sent only when the pharmacist typed the invoice in because the pharmacy
// software could not be read. Its PDF is then uploaded separately.
const BodySchema = z
  .object({
    orderId: z.string().uuid(),
    invoiceNumber: z.string().trim().min(1).max(64),
    invoice: InvoiceSchema.optional(),
  })
  .refine((body) => !body.invoice || body.invoice.invoiceNumber === body.invoiceNumber);

function enteredInvoiceProvider(invoice: Invoice): PharmacyProvider {
  return new ManualInvoiceProvider({
    findInvoice: async (invoiceNumber) =>
      invoiceNumber === invoice.invoiceNumber ? invoice : null,
    findPdf: async () => null,
  });
}

const REASON_MESSAGES = {
  order_not_approved: "This order is not waiting for an invoice.",
  invoice_already_linked: "That invoice number is already linked to an order.",
  no_proforma: "This order has no proforma.",
  pharmacy_error: "The invoice could not be read from the pharmacy system.",
} as const;

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization) return json({ error: "Sign in first" }, 401);

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return json({ error: "Check the order and invoice details." }, 400);

  const asUser = userClient(authorization);
  const { data: authData, error: authError } = await asUser.auth.getUser();
  if (authError || !authData.user) return json({ error: "Sign in first" }, 401);

  const { data: profile, error: profileError } = await asUser
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();
  if (profileError || profile?.role !== "pharmacist") {
    return json({ error: "Only a pharmacist can link an invoice." }, 403);
  }

  const db = serviceClient();
  const store: InvoiceLinkStore = {
    async getOrderStatus(orderId) {
      const { data, error } = await db
        .from("orders")
        .select("status")
        .eq("id", orderId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.status ?? null;
    },
    async getLatestProforma(orderId): Promise<ProformaTotals | null> {
      const { data, error } = await db
        .from("proformas")
        .select("subtotal_paise, gst_included_paise, delivery_fee_paise, total_paise")
        .eq("order_id", orderId)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        subtotalPaise: Number(data.subtotal_paise),
        gstIncludedPaise: Number(data.gst_included_paise),
        deliveryFeePaise: Number(data.delivery_fee_paise),
        totalPaise: Number(data.total_paise),
      };
    },
    async findOrderByInvoiceNumber(invoiceNumber) {
      const { data, error } = await db
        .from("invoices")
        .select("order_id")
        .eq("invoice_number", invoiceNumber)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data?.order_id ?? null;
    },
    async uploadInvoicePdf(orderId, pdf) {
      const path = `${orderId}/invoice.pdf`;
      const { error } = await db.storage
        .from("invoices")
        .upload(path, pdf, { contentType: "application/pdf", upsert: true });
      if (error) throw new Error(error.message);
      return path;
    },
    async saveInvoice({ orderId, invoice, pdfPath, matchesProforma }) {
      const { error } = await db.from("invoices").insert({
        order_id: orderId,
        invoice_number: invoice.invoiceNumber,
        invoice_date: invoice.invoiceDate,
        lines: invoice.lines,
        cgst_paise: invoice.cgstPaise,
        sgst_paise: invoice.sgstPaise,
        igst_paise: invoice.igstPaise,
        total_paise: invoice.totalPaise,
        pdf_path: pdfPath,
        matches_proforma: matchesProforma,
      });
      if (error) throw new Error(error.message);
    },
    async deleteInvoice(orderId) {
      const { error } = await db.from("invoices").delete().eq("order_id", orderId);
      if (error) throw new Error(error.message);
    },
    async markInvoiceCreated(orderId) {
      const { error } = await asUser.rpc("transition_order", {
        p_order_id: orderId,
        p_to: "invoice_created",
      });
      if (error) throw new Error(error.message);
    },
    async releaseForPayment(orderId) {
      const { error } = await asUser.rpc("release_invoice_for_payment", { p_order_id: orderId });
      if (error) {
        logError("link-invoice release", error.message);
        return false;
      }
      return true;
    },
  };

  try {
    const { orderId, invoiceNumber, invoice } = body.data;
    const provider = invoice ? enteredInvoiceProvider(invoice) : createPharmacyProvider(db);
    const result = await linkInvoice({ provider, store }, { orderId, invoiceNumber });
    if (result.ok) return json(result);
    const status = result.reason === "pharmacy_error" ? 502 : 409;
    return json({ error: REASON_MESSAGES[result.reason], reason: result.reason }, status);
  } catch (error) {
    return serverError("link-invoice", error);
  }
});
