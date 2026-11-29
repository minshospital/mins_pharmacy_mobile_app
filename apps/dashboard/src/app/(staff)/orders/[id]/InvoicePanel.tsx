"use client";

import { formatIst, formatRupees } from "@minshospital/shared";
import { useActionState } from "react";
import type { InvoiceSummary } from "@/lib/invoices";
import {
  linkInvoiceAction,
  releaseForPaymentAction,
  uploadInvoicePdfAction,
  type InvoiceActionState,
} from "./invoice-actions";

const initialState: InvoiceActionState = {};

function Feedback({ state }: { state: InvoiceActionState }) {
  if (state.error) {
    return (
      <p className="alert" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.notice) return <p role="status">{state.notice}</p>;
  return null;
}

function LinkInvoiceForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(linkInvoiceAction, initialState);
  return (
    <form action={action} className="stack">
      <p className="muted">
        Create the invoice in the pharmacy software, then enter its number here.
      </p>
      <input type="hidden" name="orderId" value={orderId} />
      <label>
        Invoice number
        <input name="invoiceNumber" required maxLength={64} autoComplete="off" />
      </label>
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="primary">
        {pending ? "Reading invoice…" : state.error ? "Try again" : "Link invoice"}
      </button>
    </form>
  );
}

function UploadPdfForm({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(uploadInvoicePdfAction, initialState);
  return (
    <form action={action} className="stack">
      <p>
        <span className="flag flag-warn">PDF missing</span> The pharmacy software gave no PDF.
        Upload it to send the invoice to the customer.
      </p>
      <input type="hidden" name="orderId" value={orderId} />
      <input type="file" name="pdf" accept="application/pdf" required />
      <Feedback state={state} />
      <button type="submit" disabled={pending}>
        {pending ? "Uploading…" : "Upload PDF"}
      </button>
    </form>
  );
}

function ReleaseForm({ orderId, mismatch }: { orderId: string; mismatch: boolean }) {
  const [state, action, pending] = useActionState(releaseForPaymentAction, initialState);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      {mismatch && (
        <label>
          <input type="checkbox" name="acknowledgeMismatch" required /> I have checked the
          difference and the customer should pay the invoice total.
        </label>
      )}
      <Feedback state={state} />
      <button type="submit" disabled={pending} className="primary">
        {pending ? "Sending…" : "Send to customer for payment"}
      </button>
    </form>
  );
}

function InvoiceDetails({ invoice }: { invoice: InvoiceSummary }) {
  const difference =
    invoice.proformaSubtotalPaise === null
      ? null
      : invoice.totalPaise - invoice.proformaSubtotalPaise;
  return (
    <dl>
      <dt>Invoice</dt>
      <dd className="mono">{invoice.invoiceNumber}</dd>
      <dt>Date</dt>
      <dd>{formatIst(invoice.invoiceDate)}</dd>
      <dt>Total (incl. GST {formatRupees(invoice.gstPaise)})</dt>
      <dd>{formatRupees(invoice.totalPaise)}</dd>
      <dt>Proforma</dt>
      <dd>
        {invoice.matchesProforma ? (
          "Matches"
        ) : (
          <span className="flag flag-out">
            {difference === null
              ? "Differs"
              : `${formatRupees(Math.abs(difference))} ${difference > 0 ? "more" : "less"}`}
            {invoice.mismatchAcknowledged && ", accepted by pharmacist"}
          </span>
        )}
      </dd>
    </dl>
  );
}

export interface InvoicePanelProps {
  orderId: string;
  invoice: InvoiceSummary | null;
  canLink: boolean;
  canRelease: boolean;
}

export function InvoicePanel({ orderId, invoice, canLink, canRelease }: InvoicePanelProps) {
  if (!invoice && !canLink) return null;
  return (
    <section className="actions stack">
      <h2>Invoice</h2>
      {!invoice && canLink && <LinkInvoiceForm orderId={orderId} />}
      {invoice && <InvoiceDetails invoice={invoice} />}
      {invoice && canRelease && !invoice.hasPdf && <UploadPdfForm orderId={orderId} />}
      {invoice && canRelease && invoice.hasPdf && (
        <ReleaseForm orderId={orderId} mismatch={!invoice.matchesProforma} />
      )}
    </section>
  );
}
