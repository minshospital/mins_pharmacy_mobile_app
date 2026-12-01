import { describe, expect, it } from "vitest";
import {
  ConfirmDeliveryInputSchema,
  MarkDeliveryFailedInputSchema,
  confirmOutcomeMessage,
  deliveryErrorMessage,
} from "./delivery.ts";

const orderId = "20000000-0000-4000-8000-00000000000a";

describe("ConfirmDeliveryInputSchema", () => {
  it("accepts a 4-digit code and whole paise", () => {
    const parsed = ConfirmDeliveryInputSchema.parse({
      orderId,
      code: " 0420 ",
      codCollectedPaise: 12500,
    });
    expect(parsed.code).toBe("0420");
  });

  it.each(["123", "12345", "12a4", ""])("rejects code %j", (code) => {
    expect(
      ConfirmDeliveryInputSchema.safeParse({ orderId, code, codCollectedPaise: 0 }).success,
    ).toBe(false);
  });

  it("rejects fractional or negative cash", () => {
    expect(
      ConfirmDeliveryInputSchema.safeParse({ orderId, code: "1234", codCollectedPaise: 1.5 })
        .success,
    ).toBe(false);
    expect(
      ConfirmDeliveryInputSchema.safeParse({ orderId, code: "1234", codCollectedPaise: -1 })
        .success,
    ).toBe(false);
  });
});

describe("MarkDeliveryFailedInputSchema", () => {
  it("needs a real reason", () => {
    expect(MarkDeliveryFailedInputSchema.safeParse({ orderId, reason: "  " }).success).toBe(false);
    expect(
      MarkDeliveryFailedInputSchema.parse({ orderId, reason: " Customer not home " }).reason,
    ).toBe("Customer not home");
  });
});

describe("messages", () => {
  it("maps known error codes and falls back for unknown ones", () => {
    expect(deliveryErrorMessage("cod_amount_mismatch")).toMatch(/cash/);
    expect(deliveryErrorMessage("something_else")).toMatch(/try again/);
  });

  it("explains each confirm outcome", () => {
    expect(confirmOutcomeMessage("locked")).toMatch(/failed/);
    expect(confirmOutcomeMessage("wrong_code")).toMatch(/wrong/);
  });
});
