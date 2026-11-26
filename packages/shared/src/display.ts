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
