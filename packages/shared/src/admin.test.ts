import { describe, expect, it } from "vitest";
import { adminErrorMessage } from "./display.ts";
import { parseRupees, splitList } from "./money.ts";
import { canActorTransition } from "./order-state.ts";
import { belowMinimumOrder } from "./proforma.ts";
import { CreateStaffSchema, DeliverySettingsSchema, SetRoleSchema } from "./schemas.ts";

describe("parseRupees", () => {
  it.each([
    ["30", 3000],
    ["30.5", 3050],
    ["30.05", 3005],
    [" 1,250.00 ", 125000],
    ["0", 0],
  ] as const)("parses %s as %i paise", (input, paise) => {
    expect(parseRupees(input)).toBe(paise);
  });

  it.each(["", "abc", "-5", "1.234", "12345678"])("rejects %s", (input) => {
    expect(parseRupees(input)).toBeNull();
  });
});

describe("splitList", () => {
  it("splits on commas, spaces and new lines", () => {
    expect(splitList("600001, 600002\n600003  ,\n")).toEqual(["600001", "600002", "600003"]);
  });
});

describe("belowMinimumOrder", () => {
  it("is false when no minimum is set", () => {
    expect(belowMinimumOrder(100, 0)).toBe(false);
  });

  it("flags totals under the minimum only", () => {
    expect(belowMinimumOrder(19999, 20000)).toBe(true);
    expect(belowMinimumOrder(20000, 20000)).toBe(false);
  });
});

describe("DeliverySettingsSchema", () => {
  const valid = { pincodes: ["600001", "600002"], deliveryFeePaise: 3000, minOrderPaise: 20000 };

  it("accepts valid settings", () => {
    expect(DeliverySettingsSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects duplicate or malformed pincodes and negative amounts", () => {
    expect(
      DeliverySettingsSchema.safeParse({ ...valid, pincodes: ["600001", "600001"] }).success,
    ).toBe(false);
    expect(DeliverySettingsSchema.safeParse({ ...valid, pincodes: ["060001"] }).success).toBe(
      false,
    );
    expect(DeliverySettingsSchema.safeParse({ ...valid, pincodes: [] }).success).toBe(false);
    expect(DeliverySettingsSchema.safeParse({ ...valid, deliveryFeePaise: -1 }).success).toBe(
      false,
    );
    expect(DeliverySettingsSchema.safeParse({ ...valid, minOrderPaise: 1.5 }).success).toBe(false);
  });
});

describe("CreateStaffSchema", () => {
  const valid = {
    email: " Staff@Example.com ",
    fullName: "Test Staff",
    role: "pharmacist",
    temporaryPassword: "A-long-temp-pass-1",
  };

  it("normalises the email", () => {
    const parsed = CreateStaffSchema.parse(valid);
    expect(parsed.email).toBe("staff@example.com");
  });

  it("refuses the customer role and short passwords", () => {
    expect(CreateStaffSchema.safeParse({ ...valid, role: "customer" }).success).toBe(false);
    expect(CreateStaffSchema.safeParse({ ...valid, temporaryPassword: "short" }).success).toBe(
      false,
    );
  });

  it("refuses a long password the auth server would reject as weak", () => {
    expect(
      CreateStaffSchema.safeParse({ ...valid, temporaryPassword: "a-long-temp-pass" }).success,
    ).toBe(false);
  });
});

describe("SetRoleSchema", () => {
  it("allows customer to remove someone from staff", () => {
    const userId = "00000000-0000-4000-8000-000000000001";
    expect(SetRoleSchema.safeParse({ userId, role: "customer" }).success).toBe(true);
    expect(SetRoleSchema.safeParse({ userId, role: "owner" }).success).toBe(false);
  });
});

describe("adminErrorMessage", () => {
  it("maps known codes and falls back for unknown ones", () => {
    expect(adminErrorMessage("cannot_change_self")).toBe(
      "You cannot change your own role. Ask another admin.",
    );
    expect(adminErrorMessage("something_else")).toBe(
      "Could not save the change. Please try again.",
    );
  });
});

describe("canActorTransition", () => {
  it("follows the cancel rules per role", () => {
    expect(canActorTransition("approved", "cancelled", "pharmacist")).toBe(true);
    expect(canActorTransition("packing", "cancelled", "pharmacist")).toBe(false);
    expect(canActorTransition("packing", "cancelled", "admin")).toBe(true);
    expect(canActorTransition("out_for_delivery", "cancelled", "admin")).toBe(false);
  });
});
