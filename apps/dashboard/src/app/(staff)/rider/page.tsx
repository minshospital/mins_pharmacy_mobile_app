import { formatRupees } from "@minshospital/shared";
import Link from "next/link";
import { StatusChip } from "@/components/StatusChip";
import { requireStaff } from "@/lib/auth";
import { getCodAmountDue, listRiderOrders } from "@/lib/fulfilment";

export const dynamic = "force-dynamic";

export default async function RiderPage() {
  const { supabase } = await requireStaff(["rider"]);
  const orders = await listRiderOrders(supabase);
  const dues = await Promise.all(orders.map((o) => getCodAmountDue(supabase, o.id)));

  return (
    <div className="stack rider">
      <p className="muted">{orders.length} assigned to you.</p>
      {orders.length === 0 ? (
        <p className="empty">No deliveries assigned right now.</p>
      ) : (
        <ul className="rider-list stack">
          {orders.map((order, i) => (
            <li key={order.id} className="card">
              <Link href={`/rider/${order.id}`} className="stack">
                <span className="mono">Order {order.id.slice(0, 8)}</span>
                <StatusChip status={order.status} />
                {order.address && (
                  <span>
                    {order.address.recipient_name}, {order.address.line1}, {order.address.pincode}
                  </span>
                )}
                <strong>
                  {(dues[i] ?? 0) > 0 ? `Collect ${formatRupees(dues[i] ?? 0)}` : "Prepaid"}
                </strong>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
