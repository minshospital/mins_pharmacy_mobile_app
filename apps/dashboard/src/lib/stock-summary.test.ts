import { describe, expect, it } from "vitest";
import { currentIstMonth, summariseStock } from "./stock-summary";

describe("currentIstMonth", () => {
  it("uses the IST calendar, not UTC", () => {
    // 31 Dec 2026 20:00 UTC is already 1 Jan 2027 in India.
    expect(currentIstMonth(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01");
  });
});

describe("summariseStock", () => {
  it("adds up batches that have not expired", () => {
    const summary = summariseStock(
      [
        { quantity: 5, expiry: "2026-10" },
        { quantity: 10, expiry: "2027-06" },
        { quantity: 4, expiry: "2026-11" },
      ],
      "2026-11",
    );
    expect(summary).toEqual({ available: 14, nearestExpiry: "2026-11", expiresSoon: true });
  });

  it("does not flag a batch expiring well after the short-expiry window", () => {
    expect(summariseStock([{ quantity: 3, expiry: "2027-06" }], "2026-11").expiresSoon).toBe(false);
  });

  it("handles the year boundary for the short-expiry window", () => {
    expect(summariseStock([{ quantity: 3, expiry: "2027-01" }], "2026-11").expiresSoon).toBe(true);
    expect(summariseStock([{ quantity: 3, expiry: "2027-02" }], "2026-11").expiresSoon).toBe(false);
  });

  it("reports nothing available when there are no usable batches", () => {
    expect(summariseStock([{ quantity: 0, expiry: "2028-01" }], "2026-11")).toEqual({
      available: 0,
      nearestExpiry: null,
      expiresSoon: false,
    });
  });
});
