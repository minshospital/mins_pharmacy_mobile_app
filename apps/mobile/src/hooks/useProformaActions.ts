import { useRef, useState } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { transitionErrorMessage } from "@minshospital/shared/display";
import { supabase } from "../lib/supabase";
import { approveErrorMessage, reviewReason, type ReviewDecision } from "../lib/proforma-review";

async function readFunctionError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const body: unknown = await (error.context as Response).json().catch(() => null);
    return approveErrorMessage(body);
  }
  return "We could not reach the pharmacy. Check your connection and try again.";
}

export function useProformaActions(orderId: string, onDone: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A ref, not state, so a fast second tap is blocked before the re-render.
  const inFlight = useRef(false);

  async function run(action: () => Promise<string | null>): Promise<boolean> {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const failure = await action();
      setError(failure);
      await onDone();
      return failure === null;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function approve(): Promise<boolean> {
    return run(async () => {
      const { error: invokeError } = await supabase.functions.invoke("approve-proforma", {
        body: { orderId },
      });
      return invokeError ? readFunctionError(invokeError) : null;
    });
  }

  function decline(decision: ReviewDecision, text: string): Promise<boolean> {
    const reason = reviewReason(decision, text);
    if (!reason) {
      setError(
        decision === "changes" ? "Tell us what to change." : "Please give a reason for rejecting.",
      );
      return Promise.resolve(false);
    }
    return run(async () => {
      const { error: rpcError } = await supabase.rpc("transition_order", {
        p_order_id: orderId,
        p_to: "proforma_rejected",
        p_reason: reason,
      });
      return rpcError ? transitionErrorMessage(rpcError.message) : null;
    });
  }

  return { approve, decline, busy, error };
}
