import { describe, expect, it } from "vitest";
import { formatIndianPhone, toE164 } from "./phone";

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

describe("formatIndianPhone", () => {
  it("groups an E.164 Indian number", () => {
    expect(formatIndianPhone("+919876543210")).toBe("+91 98765 43210");
  });
  it("accepts the number without a plus, as Supabase Auth stores it", () => {
    expect(formatIndianPhone("919876543210")).toBe("+91 98765 43210");
  });
  it("leaves other values unchanged", () => {
    expect(formatIndianPhone("12345")).toBe("12345");
    expect(formatIndianPhone(null)).toBeNull();
  });
});
