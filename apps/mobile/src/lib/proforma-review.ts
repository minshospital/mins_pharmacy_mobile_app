import { approveProformaMessage } from "@minshospital/shared/display";

export type ReviewDecision = "reject" | "changes";

const MAX_REASON_LENGTH = 500;

// The pharmacist sees this prefix on the rejected order and knows a revised proforma is wanted.
export const CHANGES_PREFIX = "Changes requested: ";

export function reviewReason(decision: ReviewDecision, text: string): string | null {
  const trimmed = text.trim().slice(0, MAX_REASON_LENGTH);
  if (!trimmed) return null;
  return decision === "changes" ? `${CHANGES_PREFIX}${trimmed}` : trimmed;
}

type FunctionErrorBody = { outcome?: unknown; error?: unknown };

// The approve-proforma function answers a refused approval with its outcome and a message.
export function approveErrorMessage(body: unknown): string {
  if (typeof body === "object" && body !== null) {
    const { outcome, error } = body as FunctionErrorBody;
    if (typeof outcome === "string") return approveProformaMessage(outcome);
    if (typeof error === "string") return error;
  }
  return approveProformaMessage("unknown");
}
