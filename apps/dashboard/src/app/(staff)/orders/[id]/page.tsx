import { allowedNextStates, canActorTransition, formatIst } from "@minshospital/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { getInvoiceSummary } from "@/lib/invoices";
import { getOrderDetail } from "@/lib/orders";
import { StatusChip } from "@/components/StatusChip";
import { STATUS_LABELS } from "@/lib/status-labels";
import { CancelOrder } from "./CancelOrder";
import { InvoicePanel } from "./InvoicePanel";
import { PrescriptionViewer } from "./PrescriptionViewer";
import { ReviewActions, type ReviewOptions } from "./ReviewActions";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, role } = await requireStaff(["pharmacist", "admin"]);
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  const [order, invoice] = await Promise.all([
    getOrderDetail(supabase, id.data),
    getInvoiceSummary(supabase, id.data),
  ]);
  if (!order) notFound();

  const next = new Set(allowedNextStates(order.status));
  const isPharmacist = role === "pharmacist";
  const options: ReviewOptions = {
    canStartReview: isPharmacist && next.has("under_review"),
    canReject: isPharmacist && next.has("rejected"),
    canAskClarification: isPharmacist && next.has("needs_clarification"),
    canBuildProforma: isPharmacist && next.has("proforma_sent"),
  };
  const canCancel = canActorTransition(order.status, "cancelled", role);
  const address = order.address;

  return (
    <div className="order-layout">
      <div className="order-main">
        <p>
          <Link href="/queue" className="back-link">
            ← Queue
          </Link>
        </p>
        <PrescriptionViewer photoIds={order.prescriptions.map((p) => p.id)} />
      </div>
      <aside className="order-side stack">
        <div>
          <h2 className="panel-title mono">Order {order.id.slice(0, 8)}</h2>
          <p>
            <StatusChip status={order.status} />
          </p>
          <p className="muted">Submitted {formatIst(order.created_at)}</p>
        </div>

        <ReviewActions orderId={order.id} options={options} />

        <InvoicePanel
          orderId={order.id}
          invoice={invoice}
          canLink={isPharmacist && next.has("invoice_created")}
          canRelease={isPharmacist && next.has("payment_pending")}
        />

        {address && (
          <section>
            <h2>Deliver to</h2>
            <address>
              {address.recipient_name}
              <br />
              {address.line1}
              {address.line2 && <>, {address.line2}</>}
              {address.landmark && (
                <>
                  <br />
                  Near {address.landmark}
                </>
              )}
              <br />
              {address.city}, {address.state} {address.pincode}
            </address>
          </section>
        )}

        {canCancel && <CancelOrder orderId={order.id} />}

        <section>
          <h2>History</h2>
          <ol className="timeline">
            {order.order_events.map((event, i) => (
              <li key={i}>
                <strong>{STATUS_LABELS[event.to_state]}</strong>{" "}
                <span className="muted">
                  by {event.actor_role}, {formatIst(event.created_at)}
                </span>
                {event.reason && <p className="reason">“{event.reason}”</p>}
              </li>
            ))}
          </ol>
        </section>
      </aside>
    </div>
  );
}
