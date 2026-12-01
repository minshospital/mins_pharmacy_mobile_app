import { describe, expect, it } from "vitest";
import { kolkataDay, shiftDay } from "./kolkata-day";

describe("kolkataDay", () => {
  it("rolls over at midnight in India, not UTC", () => {
    expect(kolkataDay(new Date("2026-12-01T18:29:00Z"))).toBe("2026-12-01");
    expect(kolkataDay(new Date("2026-12-01T18:31:00Z"))).toBe("2026-12-02");
  });
});

describe("shiftDay", () => {
  it("moves across month ends", () => {
    expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });
});
