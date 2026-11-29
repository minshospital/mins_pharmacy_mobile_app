import { formatIst } from "@minshospital/shared";
import { requireStaff } from "@/lib/auth";
import { listQueue } from "@/lib/orders";
import { QueueList, type QueueRow } from "./QueueList";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const items = await listQueue(supabase);

  const rows: QueueRow[] = items.map((item) => ({
    id: item.id,
    shortId: item.id.slice(0, 8),
    status: item.status,
    waitingOnCustomer: item.status === "needs_clarification",
    submittedAt: formatIst(item.createdAt),
    pincode: item.pincode ?? "—",
    photoCount: item.photoCount,
  }));

  return (
    <div className="stack">
      <div className="page-head">
        <p className="muted">
          {rows.length} waiting, oldest first. <kbd>j</kbd>/<kbd>k</kbd> or arrow keys to move,{" "}
          <kbd>Enter</kbd> to open.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="empty">No prescriptions waiting.</p>
      ) : (
        <div className="card card-flush">
          <QueueList rows={rows} />
        </div>
      )}
    </div>
  );
}
