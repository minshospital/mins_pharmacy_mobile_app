import { describe, expect, it } from "vitest";
import { resizeTarget } from "./image";

describe("resizeTarget", () => {
  it("returns null when the long edge is already within the limit", () => {
    expect(resizeTarget({ width: 1200, height: 1600 })).toBeNull();
  });
  it("scales a landscape photo down to the limit on the width", () => {
    expect(resizeTarget({ width: 4000, height: 3000 })).toEqual({ width: 1600, height: 1200 });
  });
  it("scales a portrait photo down to the limit on the height", () => {
    expect(resizeTarget({ width: 3000, height: 4000 })).toEqual({ width: 1200, height: 1600 });
  });
});
