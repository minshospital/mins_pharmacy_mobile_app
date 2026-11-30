import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ManualInvoiceProvider,
  type PharmacyProvider,
} from "../../../packages/shared/src/index.ts";

// The pharmacy software is not confirmed yet, so the manual fallback is the only provider.
// The pharmacist types the invoice into the dashboard (sent to link-invoice in the request), or
// stores {number}.json (invoice details) and {number}.pdf under manual/ in the
// invoices bucket. Add a vendor provider here once the API is known.
export function createPharmacyProvider(service: SupabaseClient): PharmacyProvider {
  const bucket = service.storage.from("invoices");
  return new ManualInvoiceProvider({
    async findInvoice(invoiceNumber) {
      const { data, error } = await bucket.download(`manual/${invoiceNumber}.json`);
      if (error || !data) return null;
      try {
        return JSON.parse(await data.text());
      } catch {
        return {};
      }
    },
    async findPdf(invoiceNumber) {
      const { data, error } = await bucket.download(`manual/${invoiceNumber}.pdf`);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
  });
}
