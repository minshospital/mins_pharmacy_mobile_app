import { describe, expect, it } from "vitest";
import { codErrorMessage, showsInvoice } from "./invoice-view";

describe("showsInvoice", () => {
  it.each(["payment_pending", "cod_confirmed", "delivered"])("shows the invoice at %s", (s) => {
    expect(showsInvoice(s)).toBe(true);
  });

  it.each(["approved", "invoice_created", "cancelled"])("hides the invoice at %s", (s) => {
    expect(showsInvoice(s)).toBe(false);
  });
});

describe("codErrorMessage", () => {
  it("uses the message from the function", () => {
    expect(codErrorMessage({ error: "This order is not ready for payment." })).toBe(
      "This order is not ready for payment.",
    );
  });

  it("falls back for an unreadable body", () => {
    expect(codErrorMessage(null)).toBe("We could not confirm cash on delivery. Please try again.");
  });
});
