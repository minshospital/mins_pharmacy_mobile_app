import "server-only";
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
