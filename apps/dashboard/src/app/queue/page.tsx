import { formatIst } from "@minshospital/shared";
import { requireStaff } from "@/lib/auth";
import { listQueue } from "@/lib/orders";
import { STATUS_LABELS } from "@/lib/status-labels";
import { StaffHeader } from "../StaffHeader";
import { QueueList, type QueueRow } from "./QueueList";

export const dynamic = "force-dynamic";

export default async function QueuePage() {
  const { supabase, role } = await requireStaff(["pharmacist", "admin"]);
  const items = await listQueue(supabase);

  const rows: QueueRow[] = items.map((item) => ({
    id: item.id,
    shortId: item.id.slice(0, 8),
    statusLabel: STATUS_LABELS[item.status],
    waitingOnCustomer: item.status === "needs_clarification",
    submittedAt: formatIst(item.createdAt),
    pincode: item.pincode ?? "—",
    photoCount: item.photoCount,
  }));

  return (
    <>
      <StaffHeader role={role} />
      <main className="page">
        <div className="page-head">
          <h1>Prescription queue</h1>
          <p className="muted">
            Oldest first. <kbd>j</kbd>/<kbd>k</kbd> or arrow keys to move, <kbd>Enter</kbd> to open.
          </p>
        </div>
        {rows.length === 0 ? (
          <p className="empty">No prescriptions waiting.</p>
        ) : (
          <QueueList rows={rows} />
        )}
      </main>
    </>
  );
}
