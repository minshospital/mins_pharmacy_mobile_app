import { allowedNextStates } from "@minshospital/shared";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { getInvoiceDraft, getInvoiceSummary } from "@/lib/invoices";
import { getOrderStatus } from "@/lib/orders";
import { ManualInvoiceForm } from "./ManualInvoiceForm";

export const dynamic = "force-dynamic";

export default async function ManualInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireStaff(["pharmacist"]);
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  const [status, existing, draft] = await Promise.all([
    getOrderStatus(supabase, id.data),
    getInvoiceSummary(supabase, id.data),
    getInvoiceDraft(supabase, id.data),
  ]);
  if (!status) notFound();
  if (existing || !allowedNextStates(status).includes("invoice_created") || !draft) {
    redirect(`/orders/${id.data}`);
  }

  return (
    <div className="stack">
      <p>
        <Link href={`/orders/${id.data}`} className="back-link">
          ← Order {id.data.slice(0, 8)}
        </Link>
      </p>
      <div>
        <h2 className="panel-title">Enter invoice by hand</h2>
        <p className="muted small">
          Use this only when the pharmacy software cannot be read. Copy the invoice exactly as
          printed. Lines are filled from the approved proforma; add each batch and expiry.
        </p>
      </div>
      <ManualInvoiceForm orderId={id.data} draft={draft} />
    </div>
  );
}
