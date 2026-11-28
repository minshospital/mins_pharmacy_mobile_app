// Matches the invoices bucket limit in supabase/migrations/20261124100004_invoices_bucket.sql.
export const MAX_INVOICE_PDF_BYTES = 5 * 1024 * 1024;

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

export type PdfCheck = { ok: true } | { ok: false; message: string };

// The browser-reported type is only a hint, so the file header is checked too.
export function checkInvoicePdf(file: { size: number; type: string }, head: Uint8Array): PdfCheck {
  if (file.size === 0) return { ok: false, message: "Choose the invoice PDF to upload." };
  if (file.size > MAX_INVOICE_PDF_BYTES) {
    return { ok: false, message: "The PDF is larger than 5 MB." };
  }
  const looksLikePdf = PDF_MAGIC.every((byte, i) => head[i] === byte);
  if (file.type !== "application/pdf" || !looksLikePdf) {
    return { ok: false, message: "Only PDF files can be uploaded." };
  }
  return { ok: true };
}
