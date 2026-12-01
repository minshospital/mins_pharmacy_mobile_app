import { checkCodCollection, formatRupees } from "@minshospital/shared";
import { requireStaff } from "@/lib/auth";
import { getCodReconciliation } from "@/lib/fulfilment";
import { kolkataDay, shiftDay } from "@/lib/kolkata-day";
import { HandoverButton } from "./HandoverButton";

export const dynamic = "force-dynamic";

const DAYS_SHOWN = 14;

export default async function CodPage() {
  const { supabase } = await requireStaff(["admin"]);
  const today = kolkataDay(new Date());
  const from = shiftDay(today, -(DAYS_SHOWN - 1));
  const rows = await getCodReconciliation(supabase, from, today);

  return (
    <div className="stack">
      <div className="page-head">
        <p className="muted">
          Cash collected on delivery per rider per day (India time), last {DAYS_SHOWN} days. Mark a
          day handed in when the rider gives you the cash.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="empty">No cash-on-delivery orders delivered in this period.</p>
      ) : (
        <div className="card card-flush">
          <table className="queue">
            <thead>
              <tr>
                <th>Day</th>
                <th>Rider</th>
                <th>Orders</th>
                <th>Collected</th>
                <th>Handed in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const handedIn = row.handed_in_paise;
                const check =
                  handedIn === null ? null : checkCodCollection(row.collected_paise, handedIn);
                return (
                  <tr key={`${row.rider_id}-${row.day}`}>
                    <td>{row.day}</td>
                    <td>{row.rider_name ?? "Unnamed rider"}</td>
                    <td>{row.orders_count}</td>
                    <td>{formatRupees(row.collected_paise)}</td>
                    <td>
                      {handedIn === null
                        ? "Not yet"
                        : check?.ok
                          ? formatRupees(handedIn)
                          : `${formatRupees(handedIn)} (${check?.reason} by ${formatRupees(check?.differencePaise ?? 0)})`}
                    </td>
                    <td>
                      <HandoverButton
                        riderId={row.rider_id}
                        day={row.day}
                        label={handedIn === null ? "Mark handed in" : "Update"}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
