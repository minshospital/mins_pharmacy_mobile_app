"use client";

import {
  formatRupees,
  parseRupees,
  rupeesInput,
  type ManualInvoiceDraft,
  type ManualInvoiceLineInput,
} from "@minshospital/shared";
import { useActionState, useMemo, useState } from "react";
import { linkManualInvoiceAction, type InvoiceActionState } from "../invoice-actions";

type LineRow = Omit<ManualInvoiceLineInput, "quantity" | "gstRatePercent"> & {
  key: number;
  quantity: string;
  gstRatePercent: string;
};

const initialState: InvoiceActionState = {};

function todayInIndia(): string {
  // en-CA formats as YYYY-MM-DD, which is what a date input expects.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

function emptyRow(key: number): LineRow {
  return {
    key,
    medicineName: "",
    batch: "",
    expiry: "",
    quantity: "1",
    unitPrice: "",
    gstRatePercent: "12",
  };
}

function lineTotalPaise(row: LineRow): number | null {
  const price = parseRupees(row.unitPrice);
  const quantity = Number(row.quantity);
  if (price === null || !Number.isInteger(quantity) || quantity < 1) return null;
  return price * quantity;
}

export function ManualInvoiceForm({
  orderId,
  draft,
}: {
  orderId: string;
  draft: ManualInvoiceDraft;
}) {
  const [state, action, pending] = useActionState(linkManualInvoiceAction, initialState);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayInIndia);
  const [rows, setRows] = useState<LineRow[]>(() =>
    draft.lines.map((line, index) => ({
      key: index,
      medicineName: line.medicineName,
      batch: "",
      expiry: "",
      quantity: String(line.quantity),
      unitPrice: rupeesInput(line.unitPricePaise),
      gstRatePercent: String(line.gstRatePercent),
    })),
  );
  const [cgst, setCgst] = useState(rupeesInput(draft.cgstPaise));
  const [sgst, setSgst] = useState(rupeesInput(draft.sgstPaise));
  const [igst, setIgst] = useState("0.00");

  const totals = rows.map(lineTotalPaise);
  const totalPaise = totals.every((t) => t !== null)
    ? totals.reduce<number>((sum, t) => sum + (t ?? 0), 0)
    : null;

  // Quantity and GST rate stay as typed; the server schema coerces and validates them.
  const payload = useMemo(
    () =>
      JSON.stringify({
        invoiceNumber,
        invoiceDate,
        lines: rows.map((row) => ({
          medicineName: row.medicineName,
          batch: row.batch,
          expiry: row.expiry,
          quantity: row.quantity,
          unitPrice: row.unitPrice,
          gstRatePercent: row.gstRatePercent,
        })),
        cgst,
        sgst,
        igst,
      }),
    [invoiceNumber, invoiceDate, rows, cgst, sgst, igst],
  );

  function updateRow(key: number, field: keyof Omit<LineRow, "key">, value: string) {
    setRows((current) => current.map((r) => (r.key === key ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((current) => [...current, emptyRow(Math.max(-1, ...current.map((r) => r.key)) + 1)]);
  }

  function removeRow(key: number) {
    setRows((current) => current.filter((r) => r.key !== key));
  }

  return (
    <form action={action} className="card stack">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="invoice" value={payload} />

      <div className="manual-invoice-head">
        <label>
          Invoice number
          <input
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
            required
            maxLength={64}
            autoComplete="off"
            autoFocus
          />
        </label>
        <label>
          Invoice date
          <input
            type="date"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
            required
          />
        </label>
      </div>

      <table className="lines">
        <thead>
          <tr>
            <th>Medicine</th>
            <th>Batch</th>
            <th>Expiry</th>
            <th>Qty</th>
            <th>Price (₹, incl. GST)</th>
            <th>GST %</th>
            <th>Amount</th>
            <th aria-label="Remove line" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const amount = totals[index] ?? null;
            return (
              <tr key={row.key}>
                <td>
                  <input
                    type="text"
                    aria-label={`Medicine on line ${index + 1}`}
                    value={row.medicineName}
                    onChange={(e) => updateRow(row.key, "medicineName", e.target.value)}
                    required
                  />
                </td>
                <td>
                  <input
                    type="text"
                    aria-label={`Batch on line ${index + 1}`}
                    value={row.batch}
                    onChange={(e) => updateRow(row.key, "batch", e.target.value)}
                    required
                  />
                </td>
                <td>
                  <input
                    type="month"
                    aria-label={`Expiry on line ${index + 1}`}
                    value={row.expiry}
                    onChange={(e) => updateRow(row.key, "expiry", e.target.value)}
                    required
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    aria-label={`Quantity on line ${index + 1}`}
                    value={row.quantity}
                    onChange={(e) => updateRow(row.key, "quantity", e.target.value)}
                    required
                  />
                </td>
                <td>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Price on line ${index + 1}`}
                    value={row.unitPrice}
                    onChange={(e) => updateRow(row.key, "unitPrice", e.target.value)}
                    required
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step="0.01"
                    aria-label={`GST rate on line ${index + 1}`}
                    value={row.gstRatePercent}
                    onChange={(e) => updateRow(row.key, "gstRatePercent", e.target.value)}
                    required
                  />
                </td>
                <td className="mono">{amount === null ? "—" : formatRupees(amount)}</td>
                <td>
                  {rows.length > 1 && (
                    <button type="button" className="link" onClick={() => removeRow(row.key)}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        <button type="button" onClick={addRow}>
          Add line
        </button>
      </p>

      <div className="manual-invoice-head">
        <label>
          CGST (₹)
          <input inputMode="decimal" value={cgst} onChange={(e) => setCgst(e.target.value)} />
        </label>
        <label>
          SGST (₹)
          <input inputMode="decimal" value={sgst} onChange={(e) => setSgst(e.target.value)} />
        </label>
        <label>
          IGST (₹)
          <input inputMode="decimal" value={igst} onChange={(e) => setIgst(e.target.value)} />
        </label>
      </div>

      <dl className="totals">
        <dt>Invoice total</dt>
        <dd className="mono">{totalPaise === null ? "—" : formatRupees(totalPaise)}</dd>
      </dl>

      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "Linking invoice…" : "Link invoice"}
      </button>
    </form>
  );
}
