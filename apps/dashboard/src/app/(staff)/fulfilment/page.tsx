import { formatIst } from "@minshospital/shared";
import Link from "next/link";
import { StatusChip } from "@/components/StatusChip";
import { requireStaff } from "@/lib/auth";
import { listFulfilment, listRiders } from "@/lib/fulfilment";

export const dynamic = "force-dynamic";

export default async function FulfilmentPage() {
  const { supabase, role } = await requireStaff(["pharmacist", "packer", "admin"]);
  const [items, riders] = await Promise.all([
    listFulfilment(supabase),
    role === "packer" ? Promise.resolve([]) : listRiders(supabase),
  ]);
  const riderNames = new Map(riders.map((r) => [r.id, r.full_name ?? "Unnamed rider"]));

  return (
    <div className="stack">
      <div className="page-head">
        <p className="muted">
          {items.length} paid or cash-on-delivery orders to pack and deliver, oldest first.
        </p>
      </div>
      {items.length === 0 ? (
        <p className="empty">Nothing to pack or deliver.</p>
      ) : (
        <div className="card card-flush">
          <table className="queue">
            <thead>
              <tr>
                <th>Order</th>
                <th>Status</th>
                <th>Since</th>
                <th>Pincode</th>
                <th>Rider</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="mono">
                    <Link href={`/orders/${item.id}`}>{item.id.slice(0, 8)}</Link>
                  </td>
                  <td>
                    <StatusChip status={item.status} />
                  </td>
                  <td>{formatIst(item.updatedAt)}</td>
                  <td>{item.pincode ?? "—"}</td>
                  <td>
                    {item.riderId ? (riderNames.get(item.riderId) ?? "Assigned") : "Not assigned"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
