"use client";

import { useActionState } from "react";
import { cancelOrder, type ReviewState } from "./actions";

const initialState: ReviewState = {};

export function CancelOrder({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(cancelOrder, initialState);
  return (
    <details className="cancel-order">
      <summary>Cancel this order</summary>
      <form action={action} className="stack reason-form">
        <input type="hidden" name="orderId" value={orderId} />
        <label>
          Reason for cancelling
          <textarea
            name="reason"
            required
            maxLength={500}
            rows={2}
            placeholder="For example: customer asked to cancel by phone"
          />
        </label>
        <p className="muted small">
          The reason is saved in the order history. An uncollected cash-on-delivery payment is
          voided.
        </p>
        {state.error && (
          <p className="alert" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="danger">
          {pending ? "Cancelling…" : "Cancel order"}
        </button>
      </form>
    </details>
  );
}
