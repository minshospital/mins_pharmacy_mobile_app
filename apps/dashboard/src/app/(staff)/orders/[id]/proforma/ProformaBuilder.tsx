"use client";

import { formatRupees } from "@minshospital/shared/money";
import { belowMinimumOrder, calculateProforma } from "@minshospital/shared/proforma";
import { useActionState, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { MedicineOption } from "@/lib/medicines";
import { searchMedicinesAction, sendProforma, type SendProformaState } from "./actions";

const SEARCH_DELAY_MS = 250;
const MAX_QUANTITY = 999;

interface Line {
  medicine: MedicineOption;
  quantity: number;
  substituteFor: string;
}

const initialState: SendProformaState = {};

function useMedicineSearch(query: string) {
  const [results, setResults] = useState<MedicineOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      const result = await searchMedicinesAction(trimmed);
      if (cancelled) return;
      setLoading(false);
      if (result.ok) {
        setResults(result.medicines);
        setError(null);
      } else {
        setResults([]);
        setError(result.message);
      }
    }, SEARCH_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return { results, error, loading };
}

function StockNote({ medicine, quantity }: { medicine: MedicineOption; quantity: number }) {
  if (medicine.available < quantity) {
    return <span className="flag flag-out">Out of stock ({medicine.available} left)</span>;
  }
  if (medicine.expiresSoon) {
    return <span className="flag flag-warn">Expires {medicine.nearestExpiry}</span>;
  }
  return <span className="muted small">{medicine.available} in stock</span>;
}

export function ProformaBuilder({
  orderId,
  deliveryFeePaise,
  minOrderPaise,
}: {
  orderId: string;
  deliveryFeePaise: number;
  minOrderPaise: number;
}) {
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [state, action, pending] = useActionState(sendProforma, initialState);
  const searchRef = useRef<HTMLInputElement>(null);
  const { results, error: searchError, loading } = useMedicineSearch(query);

  useEffect(() => setHighlight(0), [results]);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      const typing =
        event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const totals = useMemo(
    () =>
      calculateProforma(
        lines.map((l) => ({
          medicineId: l.medicine.id,
          name: l.medicine.name,
          quantity: l.quantity,
          unitPricePaise: l.medicine.mrpPaise,
          gstRatePercent: l.medicine.gstRatePercent,
          inStock: l.medicine.available >= l.quantity,
        })),
        deliveryFeePaise,
      ),
    [lines, deliveryFeePaise],
  );

  function addMedicine(medicine: MedicineOption) {
    setLines((prev) =>
      prev.some((l) => l.medicine.id === medicine.id)
        ? prev
        : [...prev, { medicine, quantity: 1, substituteFor: "" }],
    );
    setQuery("");
    searchRef.current?.focus();
  }

  function updateLine(id: string, change: Partial<Omit<Line, "medicine">>) {
    setLines((prev) => prev.map((l) => (l.medicine.id === id ? { ...l, ...change } : l)));
  }

  function removeLine(id: string) {
    setLines((prev) => prev.filter((l) => l.medicine.id !== id));
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((h) => Math.min(h + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const pick = results[highlight];
      if (pick) addMedicine(pick);
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  const payload = JSON.stringify(
    lines.map((l) => ({
      medicineId: l.medicine.id,
      quantity: l.quantity,
      ...(l.substituteFor.trim() ? { substituteFor: l.substituteFor.trim() } : {}),
    })),
  );
  const chargeable = lines.some((l) => l.medicine.available >= l.quantity);

  return (
    <section className="builder stack">
      <div className="search">
        <label>
          Add medicine <kbd>/</kbd>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onSearchKey}
            placeholder="Type at least 2 letters, then ↑ ↓ and Enter"
            autoComplete="off"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="medicine-results"
          />
        </label>
        {searchError && (
          <p className="alert" role="alert">
            {searchError}
          </p>
        )}
        {query.trim().length >= 2 && !loading && !searchError && results.length === 0 && (
          <p className="muted small">No medicine matches “{query.trim()}”.</p>
        )}
        {results.length > 0 && (
          <ul id="medicine-results" className="results" role="listbox">
            {results.map((m, i) => (
              <li
                key={m.id}
                role="option"
                aria-selected={i === highlight}
                onMouseEnter={() => setHighlight(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  addMedicine(m);
                }}
              >
                <span>
                  <strong>{m.name}</strong>{" "}
                  {m.schedule !== "OTC" && <span className="flag">Sch {m.schedule}</span>}
                </span>
                <span className="mono">{formatRupees(m.mrpPaise)}</span>
                <StockNote medicine={m} quantity={1} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {lines.length === 0 ? (
        <p className="empty">No medicines yet. Search above to add the first one.</p>
      ) : (
        <table className="lines">
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Qty</th>
              <th>MRP</th>
              <th>Amount</th>
              <th>Substitute for</th>
              <th aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const inStock = l.medicine.available >= l.quantity;
              return (
                <tr key={l.medicine.id} className={inStock ? "" : "out"}>
                  <td>
                    <strong>{l.medicine.name}</strong>
                    <br />
                    <StockNote medicine={l.medicine} quantity={l.quantity} />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={1}
                      max={MAX_QUANTITY}
                      value={l.quantity}
                      aria-label={`Quantity of ${l.medicine.name}`}
                      onChange={(e) =>
                        updateLine(l.medicine.id, {
                          quantity: Math.min(
                            MAX_QUANTITY,
                            Math.max(1, Math.trunc(Number(e.target.value)) || 1),
                          ),
                        })
                      }
                    />
                  </td>
                  <td className="mono">{formatRupees(l.medicine.mrpPaise)}</td>
                  <td className="mono">
                    {inStock ? formatRupees(l.quantity * l.medicine.mrpPaise) : "—"}
                  </td>
                  <td>
                    <input
                      type="text"
                      maxLength={200}
                      value={l.substituteFor}
                      placeholder="Prescribed brand, if swapped"
                      aria-label={`${l.medicine.name} substitutes for`}
                      onChange={(e) => updateLine(l.medicine.id, { substituteFor: e.target.value })}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="link"
                      onClick={() => removeLine(l.medicine.id)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <dl className="totals">
        <dt>Medicines (incl. GST)</dt>
        <dd className="mono">{formatRupees(totals.subtotalPaise)}</dd>
        <dt className="muted">GST included</dt>
        <dd className="mono muted">{formatRupees(totals.gstIncludedPaise)}</dd>
        <dt>Delivery</dt>
        <dd className="mono">{formatRupees(totals.deliveryFeePaise)}</dd>
        <dt>
          <strong>Total</strong>
        </dt>
        <dd className="mono">
          <strong>{formatRupees(totals.totalPaise)}</strong>
        </dd>
      </dl>
      {lines.length > 0 && belowMinimumOrder(totals.totalPaise, minOrderPaise) && (
        <p className="warning-note" role="status">
          This total is below the minimum order of {formatRupees(minOrderPaise)}. You can still send
          it.
        </p>
      )}
      <p className="muted small">
        Out-of-stock lines are shown to the customer but not charged. Prices and stock are
        re-checked when you send.
      </p>

      <form action={action} className="stack">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="lines" value={payload} />
        {state.error && (
          <p className="alert" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className="primary" disabled={pending || !chargeable}>
          {pending ? "Sending…" : "Send proforma to customer"}
        </button>
      </form>
    </section>
  );
}
