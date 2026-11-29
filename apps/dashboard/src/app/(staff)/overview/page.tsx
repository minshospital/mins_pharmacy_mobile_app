import { formatIst } from "@minshospital/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { CheckIcon, ClockIcon, InboxIcon, ReceiptIcon, TruckIcon } from "@/components/icons";
import { StatusChip } from "@/components/StatusChip";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { DataError, listQueue, type QueueItem } from "@/lib/orders";
import { getOverview, listRecentActivity, type Activity, type Overview } from "@/lib/overview";

export const dynamic = "force-dynamic";

interface Kpi {
  label: string;
  value: number;
  hint: string;
  icon: ReactNode;
  tone: "primary" | "info" | "warning" | "success";
  href?: string;
}

function kpis(o: Overview): Kpi[] {
  return [
    {
      label: "Needs review",
      value: o.needsReview,
      hint: "New prescriptions and rejected quotes",
      icon: <InboxIcon />,
      tone: "primary",
      href: "/queue",
    },
    {
      label: "Waiting on customer",
      value: o.waitingOnCustomer,
      hint: "Clearer photo or quote approval",
      icon: <ClockIcon />,
      tone: "warning",
    },
    {
      label: "Ready to invoice",
      value: o.readyToInvoice,
      hint: "Approved, needs invoice number",
      icon: <ReceiptIcon />,
      tone: "info",
    },
    {
      label: "In fulfilment",
      value: o.inFulfilment,
      hint: "Invoiced through out for delivery",
      icon: <TruckIcon />,
      tone: "info",
    },
    {
      label: "Delivered today",
      value: o.deliveredToday,
      hint: "Since midnight IST",
      icon: <CheckIcon />,
      tone: "success",
    },
  ];
}

async function load(db: Parameters<typeof getOverview>[0]) {
  try {
    const [overview, activity, queue] = await Promise.all([
      getOverview(db),
      listRecentActivity(db, 8),
      listQueue(db),
    ]);
    return { ok: true as const, overview, activity, queue: queue.slice(0, 5) };
  } catch (error) {
    logServerError("overview.load", error instanceof DataError ? error.code : "unknown");
    return { ok: false as const };
  }
}

export default async function OverviewPage() {
  const { supabase } = await requireStaff(["pharmacist", "admin"]);
  const data = await load(supabase);

  if (!data.ok) {
    return (
      <div className="card empty">
        We couldn’t load the overview right now. Please refresh in a moment.
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <section className="hero">
        <div>
          <p className="hero-eyebrow">Today at the pharmacy</p>
          <h2 className="hero-title">
            {data.overview.needsReview === 0
              ? "All caught up. No prescriptions waiting."
              : `${data.overview.needsReview} prescription${data.overview.needsReview === 1 ? "" : "s"} waiting for review`}
          </h2>
        </div>
        <Link href="/queue" className="button hero-button">
          Open queue →
        </Link>
      </section>

      <div className="kpi-grid">
        {kpis(data.overview).map((kpi) => {
          const body = (
            <>
              <span className={`kpi-icon tone-${kpi.tone}`}>{kpi.icon}</span>
              <span className="kpi-value">{kpi.value}</span>
              <span className="kpi-label">{kpi.label}</span>
              <span className="kpi-hint">{kpi.hint}</span>
            </>
          );
          return kpi.href ? (
            <Link key={kpi.label} href={kpi.href} className="card kpi kpi-link">
              {body}
            </Link>
          ) : (
            <div key={kpi.label} className="card kpi">
              {body}
            </div>
          );
        })}
      </div>

      <div className="overview-grid">
        <OldestWaiting rows={data.queue} />
        <RecentActivity rows={data.activity} />
      </div>
    </div>
  );
}

function OldestWaiting({ rows }: { rows: QueueItem[] }) {
  return (
    <section className="card">
      <header className="card-head">
        <h2>Oldest waiting</h2>
        <Link href="/queue" className="small">
          View all
        </Link>
      </header>
      {rows.length === 0 ? (
        <p className="muted">Nothing in the queue.</p>
      ) : (
        <ul className="mini-list">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/orders/${row.id}`} className="mini-row">
                <span className="mono">{row.id.slice(0, 8)}</span>
                <StatusChip status={row.status} />
                <span className="muted small">{formatIst(row.createdAt)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentActivity({ rows }: { rows: Activity[] }) {
  return (
    <section className="card">
      <header className="card-head">
        <h2>Recent activity</h2>
      </header>
      {rows.length === 0 ? (
        <p className="muted">No activity yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Moved to</th>
              <th>By</th>
              <th>When</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>
                  <Link href={`/orders/${row.order_id}`} className="mono">
                    {row.order_id.slice(0, 8)}
                  </Link>
                </td>
                <td>
                  <StatusChip status={row.to_state} />
                </td>
                <td className="capitalize">{row.actor_role}</td>
                <td className="muted small">{formatIst(row.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
