import type { PharmacyError, PharmacyProvider } from "./pharmacy-provider.ts";
import type { ProformaTotals } from "./proforma.ts";
import { compareInvoiceToProforma } from "./proforma.ts";
import type { Invoice } from "./schemas.ts";

// Ports keep this logic testable. The Edge Function supplies the Supabase-backed version.
export interface InvoiceLinkStore {
  getOrderStatus(orderId: string): Promise<string | null>;
  getLatestProforma(orderId: string): Promise<ProformaTotals | null>;
  findOrderByInvoiceNumber(invoiceNumber: string): Promise<string | null>;
  uploadInvoicePdf(orderId: string, pdf: Uint8Array): Promise<string>;
  saveInvoice(record: {
    orderId: string;
    invoice: Invoice;
    pdfPath: string | null;
    matchesProforma: boolean;
  }): Promise<void>;
  deleteInvoice(orderId: string): Promise<void>;
  // Goes through transition_order with the pharmacist's own session, so the audit row names them.
  markInvoiceCreated(orderId: string): Promise<void>;
}

export type LinkInvoiceResult =
  | { ok: true; matchesProforma: boolean; differencePaise: number; pdfMissing: boolean }
  | {
      ok: false;
      reason: "order_not_approved" | "invoice_already_linked" | "no_proforma" | "pharmacy_error";
      pharmacyError?: PharmacyError;
    };

export async function linkInvoice(
  deps: { provider: PharmacyProvider; store: InvoiceLinkStore },
  input: { orderId: string; invoiceNumber: string },
): Promise<LinkInvoiceResult> {
  const { provider, store } = deps;
  const { orderId } = input;
  const invoiceNumber = input.invoiceNumber.trim();

  if ((await store.getOrderStatus(orderId)) !== "approved") {
    return { ok: false, reason: "order_not_approved" };
  }
  const proforma = await store.getLatestProforma(orderId);
  if (!proforma) return { ok: false, reason: "no_proforma" };

  const owner = await store.findOrderByInvoiceNumber(invoiceNumber);
  if (owner !== null) return { ok: false, reason: "invoice_already_linked" };

  const fetched = await provider.getInvoice(invoiceNumber);
  if (!fetched.ok) return { ok: false, reason: "pharmacy_error", pharmacyError: fetched.error };

  const comparison = compareInvoiceToProforma(fetched.value, proforma);

  // A missing PDF does not block linking: the pharmacist can upload it by hand.
  const pdf = await provider.getInvoicePdf(invoiceNumber);
  const pdfPath = pdf.ok ? await store.uploadInvoicePdf(orderId, pdf.value) : null;

  await store.saveInvoice({
    orderId,
    invoice: fetched.value,
    pdfPath,
    matchesProforma: comparison.matches,
  });
  try {
    await store.markInvoiceCreated(orderId);
  } catch (error) {
    await store.deleteInvoice(orderId);
    throw error;
  }

  return {
    ok: true,
    matchesProforma: comparison.matches,
    differencePaise: comparison.matches ? 0 : comparison.differencePaise,
    pdfMissing: pdfPath === null,
  };
}
