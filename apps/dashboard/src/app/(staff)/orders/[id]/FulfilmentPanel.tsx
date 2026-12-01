"use client";

import { useActionState } from "react";
import type { Rider } from "@/lib/fulfilment";
import {
  assignRiderAction,
  dispatchAction,
  startPackingAction,
  type FulfilmentActionState,
} from "./fulfilment-actions";

const initialState: FulfilmentActionState = {};

export interface FulfilmentOptions {
  canStartPacking: boolean;
  canAssignRider: boolean;
  canDispatch: boolean;
}

function Feedback({ state }: { state: FulfilmentActionState }) {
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

function OneClick({
  orderId,
  action,
  label,
  pendingLabel,
}: {
  orderId: string;
  action: typeof startPackingAction;
  label: string;
  pendingLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      <Feedback state={state} />
      <button type="submit" disabled={pending}>
        {pending ? pendingLabel : label}
      </button>
    </form>
  );
}

function AssignRider({
  orderId,
  riders,
  currentRiderId,
}: {
  orderId: string;
  riders: Rider[];
  currentRiderId: string | null;
}) {
  const [state, action, pending] = useActionState(assignRiderAction, initialState);
  if (riders.length === 0) {
    return <p className="muted">No riders yet. An admin can add one under Staff.</p>;
  }
  return (
    <form action={action} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      <label>
        Rider
        <select name="riderId" defaultValue={currentRiderId ?? ""} required>
          <option value="" disabled>
            Choose a rider
          </option>
          {riders.map((r) => (
            <option key={r.id} value={r.id}>
              {r.full_name ?? "Unnamed rider"}
            </option>
          ))}
        </select>
      </label>
      <Feedback state={state} />
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : currentRiderId ? "Change rider" : "Assign rider"}
      </button>
    </form>
  );
}

export function FulfilmentPanel({
  orderId,
  options,
  riders,
  currentRiderId,
  riderName,
}: {
  orderId: string;
  options: FulfilmentOptions;
  riders: Rider[];
  currentRiderId: string | null;
  riderName: string | null;
}) {
  if (!options.canStartPacking && !options.canAssignRider && !options.canDispatch) {
    return riderName ? (
      <section>
        <h2>Delivery</h2>
        <p>Rider: {riderName}</p>
      </section>
    ) : null;
  }
  return (
    <section className="stack">
      <h2>Fulfilment</h2>
      {riderName && <p>Rider: {riderName}</p>}
      {options.canStartPacking && (
        <OneClick
          orderId={orderId}
          action={startPackingAction}
          label="Start packing"
          pendingLabel="Starting…"
        />
      )}
      {options.canAssignRider && (
        <AssignRider orderId={orderId} riders={riders} currentRiderId={currentRiderId} />
      )}
      {options.canDispatch &&
        (currentRiderId ? (
          <OneClick
            orderId={orderId}
            action={dispatchAction}
            label="Hand to rider (out for delivery)"
            pendingLabel="Dispatching…"
          />
        ) : (
          <p className="muted">Assign a rider before dispatching.</p>
        ))}
    </section>
  );
}
