import { ORDER_STATES } from "@minshospital/shared";
import { describe, expect, it } from "vitest";
import { BUCKET_STATES, bucketCounts, istDayStartUtc } from "./overview-buckets";
import { STATUS_TONES } from "./status-tone";

describe("bucketCounts", () => {
  it("puts each state in at most one bucket", () => {
    for (const state of ORDER_STATES) {
      const hits = Object.values(BUCKET_STATES).filter((states) => states.includes(state));
      expect(hits.length, state).toBeLessThanOrEqual(1);
    }
  });

  it("counts statuses into their buckets and ignores closed ones", () => {
    expect(
      bucketCounts([
        "prescription_submitted",
        "under_review",
        "proforma_sent",
        "approved",
        "packing",
        "delivered",
        "cancelled",
      ]),
    ).toEqual({ needsReview: 2, waitingOnCustomer: 1, readyToInvoice: 1, inFulfilment: 1 });
  });
});

describe("istDayStartUtc", () => {
  it("returns 18:30 UTC of the previous day just after IST midnight", () => {
    expect(istDayStartUtc(new Date("2026-11-28T18:31:00Z")).toISOString()).toBe(
      "2026-11-28T18:30:00.000Z",
    );
  });

  it("stays on the same IST day just before IST midnight", () => {
    expect(istDayStartUtc(new Date("2026-11-28T18:29:00Z")).toISOString()).toBe(
      "2026-11-27T18:30:00.000Z",
    );
  });
});

describe("STATUS_TONES", () => {
  it("has a tone for every state", () => {
    for (const state of ORDER_STATES) expect(STATUS_TONES[state]).toBeDefined();
  });
});
