import { formatRupees } from "@minshospital/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StatusChip } from "@/components/StatusChip";
import { requireStaff } from "@/lib/auth";
import { getCodAmountDue, getRiderOrder } from "@/lib/fulfilment";
import { RiderActions } from "./RiderActions";

export const dynamic = "force-dynamic";

export default async function RiderOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireStaff(["rider"]);
  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) notFound();

  // RLS returns nothing for orders not assigned to this rider.
  const [order, due] = await Promise.all([
    getRiderOrder(supabase, id.data),
    getCodAmountDue(supabase, id.data),
  ]);
  if (!order) notFound();
  const address = order.address;

  return (
    <div className="stack rider">
      <p>
        <Link href="/rider" className="back-link">
          ← My deliveries
        </Link>
      </p>
      <h2 className="mono">Order {order.id.slice(0, 8)}</h2>
      <StatusChip status={order.status} />

      {address && (
        <section className="card stack">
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
            {address.city} {address.pincode}
          </address>
          <a className="button" href={`tel:${address.phone}`}>
            Call customer
          </a>
        </section>
      )}

      <p>
        <strong>
          {due > 0 ? `Collect ${formatRupees(due)} in cash` : "Prepaid. Collect nothing."}
        </strong>
      </p>

      <RiderActions
        orderId={order.id}
        status={order.status}
        dueRupees={due > 0 ? (due / 100).toFixed(2) : ""}
      />
    </div>
  );
}
