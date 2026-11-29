"use client";

import type { OrderState } from "@minshospital/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusChip } from "@/components/StatusChip";

export interface QueueRow {
  id: string;
  shortId: string;
  status: OrderState;
  waitingOnCustomer: boolean;
  submittedAt: string;
  pincode: string;
  photoCount: number;
}

export function QueueList({ rows }: { rows: QueueRow[] }) {
  const router = useRouter();
  const [active, setActive] = useState(0);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === "j" || event.key === "ArrowDown") {
        event.preventDefault();
        setActive((i) => Math.min(i + 1, rows.length - 1));
      } else if (event.key === "k" || event.key === "ArrowUp") {
        event.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
      } else if (event.key === "Enter") {
        const row = rows[active];
        if (row) router.push(`/orders/${row.id}`);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, active, router]);

  return (
    <table className="queue">
      <thead>
        <tr>
          <th>Order</th>
          <th>Status</th>
          <th>Submitted</th>
          <th>Pincode</th>
          <th>Photos</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr
            key={row.id}
            aria-selected={index === active}
            className={[
              index === active ? "active" : "",
              row.waitingOnCustomer ? "waiting" : "",
            ].join(" ")}
            onClick={() => router.push(`/orders/${row.id}`)}
            onMouseEnter={() => setActive(index)}
          >
            <td className="mono">{row.shortId}</td>
            <td>
              <StatusChip status={row.status} />
            </td>
            <td>{row.submittedAt}</td>
            <td>{row.pincode}</td>
            <td>{row.photoCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
