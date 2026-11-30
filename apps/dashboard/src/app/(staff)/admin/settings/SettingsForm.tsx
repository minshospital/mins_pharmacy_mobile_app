"use client";

import { useActionState } from "react";
import { saveDeliverySettings, type SettingsFormState } from "./actions";

const initialState: SettingsFormState = {};

export function SettingsForm({
  pincodes,
  deliveryFee,
  minOrder,
}: {
  pincodes: string;
  deliveryFee: string;
  minOrder: string;
}) {
  const [state, action, pending] = useActionState(saveDeliverySettings, initialState);
  return (
    <form action={action} className="stack">
      <label>
        Delivery pincodes
        <textarea
          name="pincodes"
          rows={5}
          required
          defaultValue={pincodes}
          placeholder="600001, 600002"
        />
        <span className="muted small">
          Separate with commas or new lines. Customers can only add addresses in these pincodes.
        </span>
      </label>
      <label>
        Delivery fee (₹)
        <input name="deliveryFee" inputMode="decimal" required defaultValue={deliveryFee} />
      </label>
      <label>
        Minimum order value (₹)
        <input name="minOrder" inputMode="decimal" required defaultValue={minOrder} />
        <span className="muted small">
          0 means no minimum. The pharmacist is warned on smaller proformas but can still send them.
        </span>
      </label>
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      {state.notice && <p role="status">{state.notice}</p>}
      <button type="submit" className="primary" disabled={pending}>
        {pending ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}
