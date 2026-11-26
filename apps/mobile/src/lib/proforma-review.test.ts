import { describe, expect, it } from "vitest";
import { approveErrorMessage, CHANGES_PREFIX, reviewReason } from "./proforma-review";

describe("reviewReason", () => {
  it("keeps a rejection reason as written, trimmed", () => {
    expect(reviewReason("reject", "  Too expensive ")).toBe("Too expensive");
  });

  it("marks a change request for the pharmacist", () => {
    expect(reviewReason("changes", "Only 1 strip please")).toBe(
      `${CHANGES_PREFIX}Only 1 strip please`,
    );
  });

  it("refuses an empty reason", () => {
    expect(reviewReason("reject", "   ")).toBeNull();
  });

  it("caps very long reasons", () => {
    expect(reviewReason("reject", "x".repeat(900))).toHaveLength(500);
  });
});

describe("approveErrorMessage", () => {
  it("explains a known outcome", () => {
    expect(approveErrorMessage({ outcome: "stock_changed", error: "x" })).toMatch(
      /no longer available/,
    );
  });

  it("uses the server message when there is no outcome", () => {
    expect(approveErrorMessage({ error: "Sign in first" })).toBe("Sign in first");
  });

  it("falls back to a generic message", () => {
    expect(approveErrorMessage(null)).toBe("We could not approve the proforma. Please try again.");
  });
});
