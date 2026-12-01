"use client";

import { useActionState } from "react";
import { recordHandoverAction, type HandoverState } from "./actions";

const initialState: HandoverState = {};

export function HandoverButton({
  riderId,
  day,
  label,
}: {
  riderId: string;
  day: string;
  label: string;
}) {
  const [state, action, pending] = useActionState(recordHandoverAction, initialState);
  return (
    <form action={action}>
      <input type="hidden" name="riderId" value={riderId} />
      <input type="hidden" name="day" value={day} />
      <button type="submit" disabled={pending}>
        {pending ? "Saving…" : label}
      </button>
      {state.error && (
        <p className="alert" role="alert">
          {state.error}
        </p>
      )}
      {state.notice && <p role="status">{state.notice}</p>}
    </form>
  );
}
