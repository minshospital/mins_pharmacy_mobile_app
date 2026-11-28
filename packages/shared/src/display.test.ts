import { describe, expect, it } from "vitest";
import {
  approveProformaMessage,
  formatIst,
  invoiceErrorMessage,
  proformaErrorMessage,
  transitionErrorMessage,
} from "./display.ts";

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

describe("proformaErrorMessage", () => {
  it("maps send_proforma codes to plain messages", () => {
    expect(proformaErrorMessage("schedule_x_blocked")).toBe(
      "Schedule X medicines cannot be sold through the app. Remove them.",
    );
    expect(proformaErrorMessage("no_items_in_stock")).toContain("in stock");
  });

  it("falls back to transition messages", () => {
    expect(proformaErrorMessage("invalid_transition")).toBe(
      transitionErrorMessage("invalid_transition"),
    );
  });
});

describe("approveProformaMessage", () => {
  it("explains a stock change in plain language", () => {
    expect(approveProformaMessage("stock_changed")).toMatch(/no longer available/);
  });

  it("falls back to a generic message", () => {
    expect(approveProformaMessage("something_else")).toBe(
      "We could not approve the proforma. Please try again.",
    );
  });
});

describe("invoiceErrorMessage", () => {
  it("maps invoice codes to plain messages", () => {
    expect(invoiceErrorMessage("invoice_pdf_missing")).toBe(
      "Upload the invoice PDF before sending it to the customer.",
    );
  });

  it("falls back to transition messages", () => {
    expect(invoiceErrorMessage("forbidden_actor")).toBe(
      "Your role is not allowed to make this change.",
    );
  });
});
