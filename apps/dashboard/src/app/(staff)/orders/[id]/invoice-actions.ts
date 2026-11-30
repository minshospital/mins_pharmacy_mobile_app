"use server";

import {
  buildManualInvoice,
  formatRupees,
  invoiceErrorMessage,
  ManualInvoiceInputSchema,
} from "@minshospital/shared";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { checkInvoicePdf } from "@/lib/invoice-pdf";
import { logServerError } from "@/lib/log";

export interface InvoiceActionState {
  error?: string;
  notice?: string;
}

const LinkSchema = z.object({
  orderId: z.string().uuid(),
  invoiceNumber: z.string().trim().min(1, "Enter the invoice number.").max(64),
});

const LinkResponseSchema = z.object({
  matchesProforma: z.boolean(),
  differencePaise: z.number().int(),
  pdfMissing: z.boolean(),
  releasedForPayment: z.boolean(),
});

const ErrorBodySchema = z.object({ error: z.string(), reason: z.string().optional() });

// The function already returns plain-language messages; anything unexpected gets a generic one.
async function functionErrorMessage(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body = ErrorBodySchema.safeParse(
      await (error.context as Response).json().catch(() => null),
    );
    if (body.success) {
      logServerError("link_invoice", body.data.reason ?? "http_error");
      return body.data.error;
    }
  }
  logServerError("link_invoice", error instanceof Error ? error.name : "unknown");
  return "The invoice could not be linked. Please try again.";
}

function linkNotice(result: z.infer<typeof LinkResponseSchema>): string {
  if (result.releasedForPayment) return "Invoice linked and sent to the customer for payment.";
  if (!result.matchesProforma) {
    const direction = result.differencePaise > 0 ? "more" : "less";
    return `Invoice linked, but it is ${formatRupees(Math.abs(result.differencePaise))} ${direction} than the proforma.`;
  }
  if (result.pdfMissing) return "Invoice linked. Upload its PDF to send it to the customer.";
  return "Invoice linked. Send it to the customer below.";
}

export async function linkInvoiceAction(
  _prev: InvoiceActionState,
  formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireStaff(["pharmacist"]);
  const parsed = LinkSchema.safeParse({
    orderId: formData.get("orderId"),
    invoiceNumber: formData.get("invoiceNumber"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Enter the invoice number." };
  }

  const { data, error } = await supabase.functions.invoke("link-invoice", { body: parsed.data });
  if (error) return { error: await functionErrorMessage(error) };

  const result = LinkResponseSchema.safeParse(data);
  revalidatePath(`/orders/${parsed.data.orderId}`);
  if (!result.success) {
    logServerError("link_invoice", "unexpected_response");
    return { notice: "Invoice linked. Refresh to see its details." };
  }
  return { notice: linkNotice(result.data) };
}

const OrderIdSchema = z.string().uuid();

function parseJson(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Used when the pharmacy software cannot be read: the pharmacist types in the printed invoice.
export async function linkManualInvoiceAction(
  _prev: InvoiceActionState,
  formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireStaff(["pharmacist"]);
  const orderId = OrderIdSchema.safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: invoiceErrorMessage("order_not_found") };

  const input = ManualInvoiceInputSchema.safeParse(parseJson(formData.get("invoice")));
  if (!input.success) {
    return { error: input.error.issues[0]?.message ?? "Check the invoice details." };
  }
  const built = buildManualInvoice(input.data);
  if (!built.ok) return { error: built.message };

  const { error } = await supabase.functions.invoke("link-invoice", {
    body: {
      orderId: orderId.data,
      invoiceNumber: built.invoice.invoiceNumber,
      invoice: built.invoice,
    },
  });
  if (error) return { error: await functionErrorMessage(error) };

  revalidatePath(`/orders/${orderId.data}`);
  redirect(`/orders/${orderId.data}`);
}

export async function uploadInvoicePdfAction(
  _prev: InvoiceActionState,
  formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireStaff(["pharmacist"]);
  const orderId = OrderIdSchema.safeParse(formData.get("orderId"));
  const file = formData.get("pdf");
  if (!orderId.success || !(file instanceof File)) {
    return { error: "Choose the invoice PDF to upload." };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkInvoicePdf(file, bytes.subarray(0, 5));
  if (!check.ok) return { error: check.message };

  // A fresh name per attempt, so a retry never collides with a half-finished earlier upload.
  const path = `${orderId.data}/invoice-${crypto.randomUUID()}.pdf`;
  const { error: uploadError } = await supabase.storage
    .from("invoices")
    .upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (uploadError) {
    logServerError("upload_invoice_pdf", uploadError.name);
    return { error: "The PDF could not be uploaded. Please try again." };
  }

  const { error } = await supabase.rpc("attach_invoice_pdf", {
    p_order_id: orderId.data,
    p_path: path,
  });
  if (error) {
    logServerError("attach_invoice_pdf", error.message);
    // Only an unattached file can be removed (storage policy), so this never touches a live PDF.
    const { error: removeError } = await supabase.storage.from("invoices").remove([path]);
    if (removeError) logServerError("remove_orphan_invoice_pdf", removeError.name);
    return { error: invoiceErrorMessage(error.message) };
  }

  revalidatePath(`/orders/${orderId.data}`);
  return { notice: "PDF uploaded." };
}

export async function releaseForPaymentAction(
  _prev: InvoiceActionState,
  formData: FormData,
): Promise<InvoiceActionState> {
  const { supabase } = await requireStaff(["pharmacist"]);
  const orderId = OrderIdSchema.safeParse(formData.get("orderId"));
  if (!orderId.success) return { error: invoiceErrorMessage("order_not_found") };

  const { error } = await supabase.rpc("release_invoice_for_payment", {
    p_order_id: orderId.data,
    p_acknowledge_mismatch: formData.get("acknowledgeMismatch") === "on",
  });
  if (error) {
    logServerError("release_invoice_for_payment", error.message);
    return { error: invoiceErrorMessage(error.message) };
  }

  revalidatePath(`/orders/${orderId.data}`);
  return { notice: "Sent to the customer for payment." };
}

export type InvoicePdfLink = { ok: true; url: string } | { ok: false; message: string };

const INVOICE_URL_SECONDS = 60;

// Logs the staff view first; the signed URL is issued only if logging succeeded.
export async function openInvoicePdfAction(orderId: string): Promise<InvoicePdfLink> {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const id = OrderIdSchema.safeParse(orderId);
  if (!id.success) return { ok: false, message: invoiceErrorMessage("order_not_found") };

  const { data: path, error } = await supabase.rpc("log_invoice_view", { p_order_id: id.data });
  if (error || typeof path !== "string") {
    logServerError("log_invoice_view", error?.message ?? "no_path");
    return { ok: false, message: invoiceErrorMessage(error?.message ?? "invoice_pdf_missing") };
  }

  const { data, error: signError } = await supabase.storage
    .from("invoices")
    .createSignedUrl(path, INVOICE_URL_SECONDS);
  if (signError || !data) {
    logServerError("sign_invoice_pdf", signError?.name ?? "no_url");
    return { ok: false, message: "The PDF could not be opened. Please try again." };
  }
  return { ok: true, url: data.signedUrl };
}
