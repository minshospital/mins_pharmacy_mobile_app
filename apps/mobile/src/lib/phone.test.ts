import { describe, expect, it } from "vitest";
import { toE164 } from "./phone";

describe("toE164", () => {
  it("accepts a plain 10 digit number", () => {
    expect(toE164("9876543210")).toBe("+919876543210");
  });
  it("accepts a +91 prefix and spaces", () => {
    expect(toE164("+91 98765 43210")).toBe("+919876543210");
  });
  it("rejects short numbers and numbers not starting 6-9", () => {
    expect(toE164("12345")).toBeNull();
    expect(toE164("5876543210")).toBeNull();
  });
});
