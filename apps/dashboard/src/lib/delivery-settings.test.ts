import { describe, expect, it } from "vitest";
import { paiseToRupeeInput, parseDeliverySettings } from "./delivery-settings";

describe("parseDeliverySettings", () => {
  it("reads all three settings", () => {
    expect(
      parseDeliverySettings([
        { key: "delivery_pincodes", value: ["600001", "600002"] },
        { key: "delivery_fee_paise", value: 3000 },
        { key: "min_order_paise", value: 20000 },
      ]),
    ).toEqual({ pincodes: ["600001", "600002"], deliveryFeePaise: 3000, minOrderPaise: 20000 });
  });

  it("treats missing or malformed values as not set", () => {
    expect(
      parseDeliverySettings([
        { key: "delivery_pincodes", value: "600001" },
        { key: "delivery_fee_paise", value: -5 },
      ]),
    ).toEqual({ pincodes: [], deliveryFeePaise: 0, minOrderPaise: 0 });
  });
});

describe("paiseToRupeeInput", () => {
  it("drops decimals for whole rupees", () => {
    expect(paiseToRupeeInput(3000)).toBe("30");
    expect(paiseToRupeeInput(3050)).toBe("30.50");
  });
});
