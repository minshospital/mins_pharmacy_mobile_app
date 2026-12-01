"use client";

import type { OrderState } from "@minshospital/shared";
import { useActionState } from "react";
import { dispatchAction, type FulfilmentActionState } from "../../orders/[id]/fulfilment-actions";
import { confirmDeliveryAction, markDeliveryFailedAction, type RiderActionState } from "../actions";

const riderInitial: RiderActionState = {};
const dispatchInitial: FulfilmentActionState = {};

function ErrorLine({ message }: { message: string | undefined }) {
  return message ? (
    <p className="alert" role="alert">
      {message}
    </p>
  ) : null;
}

function PickUp({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(dispatchAction, dispatchInitial);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      <ErrorLine message={state.error} />
      {state.notice && <p role="status">{state.notice}</p>}
      <button type="submit" disabled={pending}>
        {pending ? "Starting…" : "Picked up, start delivery"}
      </button>
    </form>
  );
}

function ConfirmDelivery({ orderId, dueRupees }: { orderId: string; dueRupees: string }) {
  const [state, action, pending] = useActionState(confirmDeliveryAction, riderInitial);
  if (state.done) return <p role="status">Delivered. Thank you.</p>;
  return (
    <form action={action} className="stack card">
      <input type="hidden" name="orderId" value={orderId} />
      <label>
        Delivery code from the customer
        <input
          name="code"
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          autoComplete="one-time-code"
          required
        />
      </label>
      {dueRupees && (
        <label>
          Cash collected (₹)
          <input name="cash" inputMode="decimal" defaultValue={dueRupees} required />
        </label>
      )}
      <ErrorLine message={state.error} />
      <button type="submit" disabled={pending}>
        {pending ? "Checking…" : "Confirm delivery"}
      </button>
    </form>
  );
}

function MarkFailed({ orderId }: { orderId: string }) {
  const [state, action, pending] = useActionState(markDeliveryFailedAction, riderInitial);
  if (state.done) return <p role="status">Marked as failed. The pharmacy will follow up.</p>;
  return (
    <details>
      <summary>Could not deliver</summary>
      <form action={action} className="stack reason-form">
        <input type="hidden" name="orderId" value={orderId} />
        <label>
          What happened?
          <textarea name="reason" required minLength={3} maxLength={300} rows={2} />
        </label>
        <ErrorLine message={state.error} />
        <button type="submit" disabled={pending} className="danger">
          {pending ? "Saving…" : "Mark delivery failed"}
        </button>
      </form>
    </details>
  );
}

export function RiderActions({
  orderId,
  status,
  dueRupees,
}: {
  orderId: string;
  status: OrderState;
  dueRupees: string;
}) {
  if (status === "packing") return <PickUp orderId={orderId} />;
  if (status !== "out_for_delivery") return null;
  return (
    <div className="stack">
      <ConfirmDelivery orderId={orderId} dueRupees={dueRupees} />
      <MarkFailed orderId={orderId} />
    </div>
  );
}
