import { describe, expect, it } from "vitest";
import { pendingPhotoIndexes, prescriptionPath } from "./prescription-path";

describe("prescriptionPath", () => {
  it("starts with the customer id so storage policies accept it", () => {
    expect(prescriptionPath("cust", "order", 2)).toBe("cust/order/2.jpg");
  });
});

describe("pendingPhotoIndexes", () => {
  it("returns every index on a first attempt", () => {
    expect(pendingPhotoIndexes(3, [], "c", "o")).toEqual([0, 1, 2]);
  });
  it("skips photos already recorded so a retry does not duplicate them", () => {
    expect(pendingPhotoIndexes(3, ["c/o/0.jpg", "c/o/2.jpg"], "c", "o")).toEqual([1]);
  });
  it("returns nothing once every photo is recorded", () => {
    expect(pendingPhotoIndexes(1, ["c/o/0.jpg"], "c", "o")).toEqual([]);
  });
});
