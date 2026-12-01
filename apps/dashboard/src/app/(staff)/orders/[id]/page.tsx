import { allowedNextStates, canActorTransition, formatIst } from "@minshospital/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { getAssignedRiderId, listRiders } from "@/lib/fulfilment";
import { getInvoiceSummary } from "@/lib/invoices";
import { getOrderDetail } from "@/lib/orders";
import { StatusChip } from "@/components/StatusChip";
import { STATUS_LABELS } from "@/lib/status-labels";
import { CancelOrder } from "./CancelOrder";
import { FulfilmentPanel, type FulfilmentOptions } from "./FulfilmentPanel";
import { InvoicePanel } from "./InvoicePanel";
import { PrescriptionViewer } from "./PrescriptionViewer";
import { ReviewActions, type ReviewOptions } from "./ReviewActions";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, role } = await requireStaff(["pharmacist", "packer", "admin"]);
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  const canAssign = role === "pharmacist" || role === "admin";
  const [order, invoice, riderId, riders] = await Promise.all([
    getOrderDetail(supabase, id.data),
    getInvoiceSummary(supabase, id.data),
    getAssignedRiderId(supabase, id.data),
    canAssign ? listRiders(supabase) : Promise.resolve([]),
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
  const fulfilment: FulfilmentOptions = {
    canStartPacking: canActorTransition(order.status, "packing", role),
    canAssignRider:
      canAssign && ["paid", "cod_confirmed", "packing", "delivery_failed"].includes(order.status),
    canDispatch: canActorTransition(order.status, "out_for_delivery", role),
  };
  const riderName = riderId
    ? (riders.find((r) => r.id === riderId)?.full_name ?? "Assigned")
    : null;
  // Packers see what they need to pack and ship, not the prescription.
  const isPacker = role === "packer";
  const address = order.address;

  return (
    <div className="order-layout">
      <div className="order-main">
        <p>
          <Link href={isPacker ? "/fulfilment" : "/queue"} className="back-link">
            ← {isPacker ? "Fulfilment" : "Queue"}
          </Link>
        </p>
        {isPacker ? (
          <p className="muted">Prescriptions are visible to pharmacists and admins only.</p>
        ) : (
          <PrescriptionViewer photoIds={order.prescriptions.map((p) => p.id)} />
        )}
      </div>
      <aside className="order-side stack">
        <div>
          <h2 className="panel-title mono">Order {order.id.slice(0, 8)}</h2>
          <p>
            <StatusChip status={order.status} />
          </p>
          <p className="muted">Submitted {formatIst(order.created_at)}</p>
        </div>

        {!isPacker && <ReviewActions orderId={order.id} options={options} />}

        {!isPacker && (
          <InvoicePanel
            orderId={order.id}
            invoice={invoice}
            canLink={isPharmacist && next.has("invoice_created")}
            canRelease={isPharmacist && next.has("payment_pending")}
          />
        )}

        <FulfilmentPanel
          orderId={order.id}
          options={fulfilment}
          riders={riders}
          currentRiderId={riderId}
          riderName={riderName}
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
