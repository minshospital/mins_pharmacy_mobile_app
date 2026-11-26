import { describe, expect, it } from "vitest";
import { checkRole } from "./roles";

describe("checkRole", () => {
  it("allows a staff role in the allowed list", () => {
    expect(checkRole("pharmacist", ["pharmacist", "admin"])).toEqual({
      ok: true,
      role: "pharmacist",
    });
  });

  it("forbids a staff role outside the allowed list", () => {
    expect(checkRole("rider", ["pharmacist"])).toEqual({ ok: false, reason: "forbidden" });
  });

  it.each(["customer", null, undefined, "", "superuser", 42])("treats %s as not staff", (role) => {
    expect(checkRole(role, ["pharmacist", "admin"])).toEqual({
      ok: false,
      reason: "not_staff",
    });
  });
});
