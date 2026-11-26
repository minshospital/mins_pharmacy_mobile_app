const IST_FORMAT = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

// Timestamps are stored in UTC; staff and customers always read them in IST.
export function formatIst(value: Date | string): string {
  const parts = IST_FORMAT.formatToParts(typeof value === "string" ? new Date(value) : value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")} ${get("dayPeriod").toLowerCase()}`;
}

const TRANSITION_MESSAGES: Record<string, string> = {
  invalid_transition: "This order has moved on. Refresh to see its current status.",
  forbidden_actor: "Your role is not allowed to make this change.",
  reason_required: "Please give a reason.",
  order_not_found: "This order no longer exists.",
};

export function transitionErrorMessage(code: string): string {
  return TRANSITION_MESSAGES[code] ?? "Could not update the order. Please try again.";
}

const PROFORMA_MESSAGES: Record<string, string> = {
  schedule_x_blocked: "Schedule X medicines cannot be sold through the app. Remove them.",
  medicine_not_found: "A medicine is no longer in the pharmacy list. Search for it again.",
  no_items_in_stock: "None of the medicines are in stock. Add at least one in-stock item.",
  duplicate_medicine: "Each medicine can only be added once.",
  invalid_lines: "Some lines are not valid. Check the quantities.",
};

// Error codes raised by send_proforma; anything else is a transition error.
export function proformaErrorMessage(code: string): string {
  return PROFORMA_MESSAGES[code] ?? transitionErrorMessage(code);
}
