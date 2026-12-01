import { describe, expect, it } from "vitest";
import { ORDER_STATES } from "@minshospital/shared/order-state";
import { buildTimeline, presentStatus } from "./order-status";

const CREATED = "2026-11-28T05:02:00Z";

describe("presentStatus", () => {
  it("has a label for every order state", () => {
    for (const state of ORDER_STATES) {
      expect(presentStatus(state).chip.length).toBeGreaterThan(0);
    }
  });

  it("marks a sent quote as pending the customer", () => {
    expect(presentStatus("proforma_sent")).toMatchObject({
      chip: "Quote Pending",
      tone: "warning",
    });
  });

  it("falls back for an unknown state", () => {
    expect(presentStatus("something_new").chip).toBe("In Progress");
  });
});

describe("buildTimeline", () => {
  it("starts with only the first step current", () => {
    const steps = buildTimeline("prescription_submitted", CREATED, []);
    expect(steps.map((s) => s.state)).toEqual([
      "current",
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
    ]);
    expect(steps[0]?.at).toBe(CREATED);
  });

  it("uses the first event time for a reached step", () => {
    const steps = buildTimeline("proforma_sent", CREATED, [
      { toState: "under_review", createdAt: "2026-11-28T05:10:00Z" },
      { toState: "proforma_sent", createdAt: "2026-11-28T05:45:00Z" },
    ]);
    expect(steps[0]?.state).toBe("done");
    expect(steps[1]).toEqual({
      label: "Quote Ready",
      state: "current",
      at: "2026-11-28T05:45:00Z",
    });
    expect(steps[2]?.at).toBeNull();
  });

  it("marks every step done once delivered", () => {
    const steps = buildTimeline("delivered", CREATED, []);
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("keeps progress where a cancelled order stopped", () => {
    const steps = buildTimeline("cancelled", CREATED, [
      { toState: "proforma_sent", createdAt: "2026-11-28T05:45:00Z" },
      { toState: "cancelled", createdAt: "2026-11-28T06:00:00Z" },
    ]);
    expect(steps.map((s) => s.state).slice(0, 3)).toEqual(["done", "current", "pending"]);
  });
});
