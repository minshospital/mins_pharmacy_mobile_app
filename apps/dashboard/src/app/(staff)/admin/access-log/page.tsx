import { formatIst } from "@minshospital/shared";
import Link from "next/link";
import { listAccessLog, type AccessLogPage } from "@/lib/access-log";
import {
  ACCESS_LOG_PAGE_SIZE,
  parseAccessLogFilters,
  type AccessLogFilters,
} from "@/lib/access-log-filters";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { DataError } from "@/lib/orders";
import { listStaff, type StaffMember } from "@/lib/staff";

export const dynamic = "force-dynamic";

function pageHref(filters: AccessLogFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.viewerId) params.set("viewer", filters.viewerId);
  params.set("page", String(page));
  return `/admin/access-log?${params.toString()}`;
}

export default async function AccessLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { supabase } = await requireStaff(["admin"]);
  const filters = parseAccessLogFilters(await searchParams);

  const data = await Promise.all([listAccessLog(supabase, filters), listStaff(supabase)]).catch(
    (error: unknown) => {
      logServerError("admin.accessLog", error instanceof DataError ? error.code : "unknown");
      return null;
    },
  );

  return (
    <div className="stack-lg">
      <p className="muted">
        Every time a staff member opens a prescription photo, it is recorded here. Entries cannot be
        edited or deleted.
      </p>
      <FilterForm filters={filters} staff={data?.[1] ?? []} />
      {data === null ? (
        <div className="card empty">We couldn’t load the access log right now. Please refresh.</div>
      ) : (
        <LogTable page={data[0]} filters={filters} />
      )}
    </div>
  );
}

function FilterForm({ filters, staff }: { filters: AccessLogFilters; staff: StaffMember[] }) {
  return (
    <form className="card filter-bar" method="get">
      <label>
        From
        <input type="date" name="from" defaultValue={filters.from} />
      </label>
      <label>
        To
        <input type="date" name="to" defaultValue={filters.to} />
      </label>
      <label>
        Staff member
        <select name="viewer" defaultValue={filters.viewerId ?? ""}>
          <option value="">Everyone</option>
          {staff.map((member) => (
            <option key={member.id} value={member.id}>
              {member.full_name ?? member.id.slice(0, 8)} ({member.role})
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="primary">
        Filter
      </button>
      <Link href="/admin/access-log" className="button">
        Clear
      </Link>
    </form>
  );
}

function LogTable({ page, filters }: { page: AccessLogPage; filters: AccessLogFilters }) {
  const lastPage = Math.max(1, Math.ceil(page.total / ACCESS_LOG_PAGE_SIZE));
  return (
    <section className="card card-flush">
      <header className="card-head">
        <h2>Prescription views</h2>
        <span className="muted small">{page.total} total</span>
      </header>
      {page.entries.length === 0 ? (
        <p className="empty">No views match these filters.</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Staff member</th>
                <th>Role</th>
                <th>Order</th>
              </tr>
            </thead>
            <tbody>
              {page.entries.map((entry) => (
                <tr key={entry.id}>
                  <td className="small">{formatIst(entry.viewedAt)}</td>
                  <td>
                    {entry.viewerName ?? <span className="mono">{entry.viewerId.slice(0, 8)}</span>}
                  </td>
                  <td className="capitalize">{entry.viewerRole ?? "—"}</td>
                  <td>
                    {entry.orderId ? (
                      <Link href={`/orders/${entry.orderId}`} className="mono">
                        {entry.orderId.slice(0, 8)}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lastPage > 1 && (
        <nav className="pager" aria-label="Pages">
          {filters.page > 1 && <Link href={pageHref(filters, filters.page - 1)}>← Newer</Link>}
          <span className="muted small">
            Page {filters.page} of {lastPage}
          </span>
          {filters.page < lastPage && (
            <Link href={pageHref(filters, filters.page + 1)}>Older →</Link>
          )}
        </nav>
      )}
    </section>
  );
}
