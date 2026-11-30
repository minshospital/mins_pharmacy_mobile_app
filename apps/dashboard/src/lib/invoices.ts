import "server-only";
import { proformaToInvoiceDraft, type ManualInvoiceDraft } from "@minshospital/shared";
import { z } from "zod";
import type { StaffSession } from "./auth";
import { DataError } from "./orders";

type Db = StaffSession["supabase"];

const InvoiceRowSchema = z.object({
  invoice_number: z.string(),
  invoice_date: z.string(),
  total_paise: z.coerce.number().int(),
  cgst_paise: z.coerce.number().int(),
  sgst_paise: z.coerce.number().int(),
  igst_paise: z.coerce.number().int(),
  pdf_path: z.string().nullable(),
  matches_proforma: z.boolean(),
  mismatch_acknowledged_at: z.string().nullable(),
});

export interface InvoiceSummary {
  invoiceNumber: string;
  invoiceDate: string;
  totalPaise: number;
  gstPaise: number;
  hasPdf: boolean;
  matchesProforma: boolean;
  mismatchAcknowledged: boolean;
  // Medicines only, which is what the pharmacy invoice covers; delivery is charged separately.
  proformaSubtotalPaise: number | null;
}

export async function getInvoiceSummary(db: Db, orderId: string): Promise<InvoiceSummary | null> {
  const [invoiceQuery, proformaQuery] = await Promise.all([
    db
      .from("invoices")
      .select(
        `invoice_number, invoice_date, total_paise, cgst_paise, sgst_paise, igst_paise,
         pdf_path, matches_proforma, mismatch_acknowledged_at`,
      )
      .eq("order_id", orderId)
      .maybeSingle(),
    db
      .from("proformas")
      .select("subtotal_paise")
      .eq("order_id", orderId)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (invoiceQuery.error || proformaQuery.error) throw new DataError("invoice_query_failed");
  if (!invoiceQuery.data) return null;

  const row = InvoiceRowSchema.parse(invoiceQuery.data);
  return {
    invoiceNumber: row.invoice_number,
    invoiceDate: row.invoice_date,
    totalPaise: row.total_paise,
    gstPaise: row.cgst_paise + row.sgst_paise + row.igst_paise,
    hasPdf: row.pdf_path !== null,
    matchesProforma: row.matches_proforma,
    mismatchAcknowledged: row.mismatch_acknowledged_at !== null,
    proformaSubtotalPaise: proformaQuery.data ? Number(proformaQuery.data.subtotal_paise) : null,
  };
}

const DraftProformaSchema = z.object({
  proforma_lines: z.array(
    z.object({
      medicine_id: z.string(),
      name: z.string(),
      quantity: z.number().int(),
      unit_price_paise: z.coerce.number().int(),
      gst_rate_percent: z.coerce.number(),
      in_stock: z.boolean(),
    }),
  ),
});

// Pre-fills the manual invoice form from the proforma the customer approved.
export async function getInvoiceDraft(db: Db, orderId: string): Promise<ManualInvoiceDraft | null> {
  const { data, error } = await db
    .from("proformas")
    .select(
      "proforma_lines(medicine_id, name, quantity, unit_price_paise, gst_rate_percent, in_stock)",
    )
    .eq("order_id", orderId)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new DataError("proforma_query_failed");
  if (!data) return null;

  const proforma = DraftProformaSchema.parse(data);
  return proformaToInvoiceDraft(
    proforma.proforma_lines.map((line) => ({
      medicineId: line.medicine_id,
      name: line.name,
      quantity: line.quantity,
      unitPricePaise: line.unit_price_paise,
      gstRatePercent: line.gst_rate_percent,
      inStock: line.in_stock,
    })),
  );
}
