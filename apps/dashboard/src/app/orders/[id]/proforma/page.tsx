import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { getDeliveryFeePaise, getLatestProforma } from "@/lib/medicines";
import { getOrderDetail } from "@/lib/orders";
import { StaffHeader } from "../../../StaffHeader";
import { PrescriptionViewer } from "../PrescriptionViewer";
import { ProformaBuilder } from "./ProformaBuilder";

export const dynamic = "force-dynamic";

export default async function ProformaPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase, role } = await requireStaff(["pharmacist"]);
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  const order = await getOrderDetail(supabase, id.data);
  if (!order) notFound();
  if (order.status !== "under_review") redirect(`/orders/${order.id}`);

  const [deliveryFeePaise, previous] = await Promise.all([
    getDeliveryFeePaise(supabase),
    getLatestProforma(supabase, order.id),
  ]);
  const rejection = [...order.order_events]
    .reverse()
    .find((e) => e.to_state === "proforma_rejected");

  return (
    <>
      <StaffHeader role={role} />
      <main className="page order-layout proforma-layout">
        <div className="order-main">
          <p>
            <Link href={`/orders/${order.id}`}>← Order {order.id.slice(0, 8)}</Link>
          </p>
          <PrescriptionViewer photoIds={order.prescriptions.map((p) => p.id)} />
        </div>
        <aside className="order-side stack">
          <div>
            <h1>Build proforma</h1>
            <p className="muted small">
              Add what the prescription asks for. Mark a swap by naming the prescribed brand.
            </p>
          </div>

          {previous && (
            <section>
              <h2>Version {previous.version} (rejected by customer)</h2>
              {rejection?.reason && <p className="reason">“{rejection.reason}”</p>}
              <ul className="small">
                {previous.proforma_lines.map((l) => (
                  <li key={l.medicine_id}>
                    {l.quantity} × {l.name}
                    {!l.in_stock && " (out of stock)"}
                    {l.substitute_for && ` for ${l.substitute_for}`}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <ProformaBuilder orderId={order.id} deliveryFeePaise={deliveryFeePaise} />
        </aside>
      </main>
    </>
  );
}
