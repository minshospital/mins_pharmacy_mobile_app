import { formatIst } from "@minshospital/shared";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { DataError } from "@/lib/orders";
import { listStaff, type StaffMember } from "@/lib/staff";
import { CreateStaffForm, RoleForm } from "./StaffForms";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const { supabase, userId } = await requireStaff(["admin"]);
  const staff = await listStaff(supabase).catch((error: unknown) => {
    logServerError("admin.listStaff", error instanceof DataError ? error.code : "unknown");
    return null;
  });

  return (
    <div className="admin-grid">
      <section className="card card-flush">
        <header className="card-head">
          <h2>Staff accounts</h2>
        </header>
        {staff === null ? (
          <p className="empty">We couldn’t load staff right now. Please refresh in a moment.</p>
        ) : (
          <StaffTable staff={staff} currentUserId={userId} />
        )}
      </section>

      <section className="card">
        <header className="card-head">
          <h2>Add staff</h2>
        </header>
        <CreateStaffForm />
      </section>
    </div>
  );
}

function StaffTable({ staff, currentUserId }: { staff: StaffMember[]; currentUserId: string }) {
  if (staff.length === 0) return <p className="empty">No staff accounts yet.</p>;
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Added</th>
          </tr>
        </thead>
        <tbody>
          {staff.map((member) => (
            <tr key={member.id}>
              <td>
                {member.full_name ?? <span className="muted">No name</span>}
                {member.must_change_password && (
                  <span className="chip chip-warning">Temporary password</span>
                )}
              </td>
              <td>
                <RoleForm
                  userId={member.id}
                  role={member.role}
                  isSelf={member.id === currentUserId}
                />
              </td>
              <td className="muted small">{formatIst(member.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
