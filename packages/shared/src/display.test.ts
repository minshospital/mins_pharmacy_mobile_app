import { describe, expect, it } from "vitest";
import { formatIst, transitionErrorMessage } from "./display.ts";

describe("formatIst", () => {
  it("shows a UTC instant in Asia/Kolkata time", () => {
    expect(formatIst(new Date("2026-11-26T06:30:00Z"))).toBe("26 Nov 2026, 12:00 pm");
  });

  it("accepts an ISO string from the database", () => {
    expect(formatIst("2026-11-25T20:00:00Z")).toBe("26 Nov 2026, 1:30 am");
  });
});

describe("transitionErrorMessage", () => {
  it.each([
    ["invalid_transition", "This order has moved on. Refresh to see its current status."],
    ["forbidden_actor", "Your role is not allowed to make this change."],
    ["reason_required", "Please give a reason."],
    ["order_not_found", "This order no longer exists."],
  ] as const)("maps %s to a plain message", (code, message) => {
    expect(transitionErrorMessage(code)).toBe(message);
  });

  it("falls back to a generic message for unknown codes", () => {
    expect(transitionErrorMessage("something_else")).toBe(
      "Could not update the order. Please try again.",
    );
  });
});
