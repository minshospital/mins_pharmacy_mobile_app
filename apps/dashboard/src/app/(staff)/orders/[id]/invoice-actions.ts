"use server";

import { formatRupees, invoiceErrorMessage } from "@minshospital/shared";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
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
