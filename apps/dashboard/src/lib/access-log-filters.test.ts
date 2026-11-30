import { describe, expect, it } from "vitest";
import { istDayBounds, pageRange, parseAccessLogFilters } from "./access-log-filters";

describe("parseAccessLogFilters", () => {
  it("keeps valid filters", () => {
    expect(
      parseAccessLogFilters({
        from: "2026-11-01",
        to: "2026-11-30",
        viewer: "00000000-0000-4000-8000-000000000001",
        page: "3",
      }),
    ).toEqual({
      from: "2026-11-01",
      to: "2026-11-30",
      viewerId: "00000000-0000-4000-8000-000000000001",
      page: 3,
    });
  });

  it("drops invalid values and defaults to page 1", () => {
    expect(
      parseAccessLogFilters({ from: "yesterday", viewer: "x", page: "-2", to: ["a", "b"] }),
    ).toEqual({ page: 1 });
  });
});

describe("istDayBounds", () => {
  it("converts IST days to UTC instants, with the end day inclusive", () => {
    expect(istDayBounds({ from: "2026-11-30", to: "2026-11-30" })).toEqual({
      start: "2026-11-29T18:30:00.000Z",
      end: "2026-11-30T18:30:00.000Z",
    });
  });

  it("returns nothing when no dates are set", () => {
    expect(istDayBounds({})).toEqual({});
  });
});

describe("pageRange", () => {
  it("returns inclusive row bounds", () => {
    expect(pageRange(1)).toEqual({ from: 0, to: 49 });
    expect(pageRange(2)).toEqual({ from: 50, to: 99 });
  });
});
