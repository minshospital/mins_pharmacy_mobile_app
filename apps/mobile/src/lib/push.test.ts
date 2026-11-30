import { describe, expect, it } from "vitest";
import { orderRouteFromNotification, pushPlatform, shouldAskForPush } from "./push";

describe("shouldAskForPush", () => {
  it("asks once a customer has an order and has not been asked", () => {
    expect(
      shouldAskForPush({ permission: "undetermined", hasOrder: true, alreadyAsked: false }),
    ).toBe(true);
  });

  it.each([
    { permission: "undetermined", hasOrder: false, alreadyAsked: false },
    { permission: "undetermined", hasOrder: true, alreadyAsked: true },
    { permission: "granted", hasOrder: true, alreadyAsked: false },
    { permission: "denied", hasOrder: true, alreadyAsked: false },
  ] as const)("does not ask for %o", (input) => {
    expect(shouldAskForPush(input)).toBe(false);
  });
});

describe("orderRouteFromNotification", () => {
  it("opens the order named in the notification", () => {
    const id = "abcdef12-0000-4000-8000-000000000001";
    expect(orderRouteFromNotification({ orderId: id })).toBe(`/orders/${id}`);
  });

  it.each([null, {}, { orderId: "../admin" }, { orderId: 42 }])("ignores %o", (data) => {
    expect(orderRouteFromNotification(data)).toBeNull();
  });
});

describe("pushPlatform", () => {
  it("accepts phones only", () => {
    expect(pushPlatform("android")).toBe("android");
    expect(pushPlatform("ios")).toBe("ios");
    expect(pushPlatform("web")).toBeNull();
  });
});
