import { describe, expect, it } from "vitest";
import { checkPincode } from "./pincode";

describe("checkPincode", () => {
  const area = ["560001", "560002"];

  it("accepts a pincode inside the delivery area", () => {
    expect(checkPincode("560001", area)).toEqual({ status: "serviceable" });
  });
  it("rejects a pincode outside the delivery area", () => {
    expect(checkPincode("110001", area)).toEqual({ status: "not_serviceable" });
  });
  it("rejects a malformed pincode before looking at the area", () => {
    expect(checkPincode("12345", area)).toEqual({ status: "invalid" });
  });
  it("reports an unconfigured area when the setting is missing or empty", () => {
    expect(checkPincode("560001", undefined)).toEqual({ status: "unconfigured" });
    expect(checkPincode("560001", [])).toEqual({ status: "unconfigured" });
  });
});
