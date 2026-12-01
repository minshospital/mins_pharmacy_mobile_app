import { describe, expect, it } from "vitest";
import { showsDeliveryCode } from "./delivery-code";

describe("showsDeliveryCode", () => {
  it("shows the code while the order is out for delivery", () => {
    expect(showsDeliveryCode("out_for_delivery")).toBe(true);
  });

  it.each(["packing", "cod_confirmed", "delivered", "delivery_failed", "cancelled"])(
    "hides the code at %s",
    (s) => {
      expect(showsDeliveryCode(s)).toBe(false);
    },
  );
});
