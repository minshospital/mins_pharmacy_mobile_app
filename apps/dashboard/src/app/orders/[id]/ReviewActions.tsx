"use client";

import Link from "next/link";
import { useActionState } from "react";
import { reviewOrder, type ReviewState } from "./actions";

export interface ReviewOptions {
  canStartReview: boolean;
  canReject: boolean;
  canAskClarification: boolean;
  canBuildProforma: boolean;
}

const initialState: ReviewState = {};

function ReasonForm({
  orderId,
  to,
  label,
  placeholder,
  danger,
}: {
  orderId: string;
  to: "rejected" | "needs_clarification";
  label: string;
  placeholder: string;
  danger?: boolean;
}) {
  const [state, action, pending] = useActionState(reviewOrder, initialState);
  return (
    <form action={action} className="stack reason-form">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="to" value={to} />
      <label>
        {label}
        <textarea name="reason" required maxLength={500} rows={2} placeholder={placeholder} />
      </label>
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={danger ? "danger" : ""}>
        {pending ? "Saving…" : label}
      </button>
    </form>
  );
}

export function ReviewActions({ orderId, options }: { orderId: string; options: ReviewOptions }) {
  const [state, action, pending] = useActionState(reviewOrder, initialState);
  const nothingToDo = !Object.values(options).some(Boolean);

  return (
    <section className="actions stack">
      <h2>Review</h2>
      {nothingToDo && <p className="muted">No review action is open for this order right now.</p>}

      {options.canStartReview && (
        <form action={action} className="stack">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="to" value="under_review" />
          {state.error && (
            <p className="alert" role="alert">
              {state.error}
            </p>
          )}
          <button type="submit" disabled={pending} className="primary">
            {pending ? "Starting…" : "Start review"}
          </button>
        </form>
      )}

      {options.canBuildProforma && (
        <Link href={`/orders/${orderId}/proforma`} className="button primary">
          Approve and build proforma
        </Link>
      )}

      {options.canAskClarification && (
        <ReasonForm
          orderId={orderId}
          to="needs_clarification"
          label="Ask for a clearer photo"
          placeholder="For example: the dosage line is cut off"
        />
      )}

      {options.canReject && (
        <ReasonForm
          orderId={orderId}
          to="rejected"
          label="Reject prescription"
          placeholder="For example: prescription has expired"
          danger
        />
      )}
    </section>
  );
}
