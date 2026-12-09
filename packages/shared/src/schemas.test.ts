import { describe, expect, it } from "vitest";
import {
  AddressSchema,
  InvoiceSchema,
  OtpCodeSchema,
  PasswordSchema,
  SignInSchema,
  SignUpSchema,
} from "./schemas.ts";
import { MockPharmacyProvider } from "./mock-pharmacy-provider.ts";

const validInvoice = {
  invoiceNumber: "INV-1",
  invoiceDate: "2026-01-01T10:00:00+05:30",
  lines: [
    {
      medicineName: "A",
      batch: "B1",
      expiry: "2027-01",
      quantity: 1,
      unitPricePaise: 5000,
      gstRatePercent: 12,
      lineTotalPaise: 5000,
    },
  ],
  cgstPaise: 268,
  sgstPaise: 268,
  igstPaise: 0,
  totalPaise: 5000,
};

describe("InvoiceSchema", () => {
  it("accepts a valid invoice", () => {
    expect(InvoiceSchema.safeParse(validInvoice).success).toBe(true);
  });

  it("rejects fractional paise", () => {
    expect(InvoiceSchema.safeParse({ ...validInvoice, totalPaise: 5000.5 }).success).toBe(false);
  });

  it("rejects a total that differs from the sum of lines", () => {
    expect(InvoiceSchema.safeParse({ ...validInvoice, totalPaise: 4000 }).success).toBe(false);
  });

  it("rejects a bad expiry format", () => {
    const bad = { ...validInvoice, lines: [{ ...validInvoice.lines[0], expiry: "01/2027" }] };
    expect(InvoiceSchema.safeParse(bad).success).toBe(false);
  });
});

describe("AddressSchema", () => {
  const address = {
    recipientName: "Test User",
    phone: "+919876543210",
    line1: "12 Test Street",
    city: "Chennai",
    state: "Tamil Nadu",
    pincode: "600001",
  };

  it("accepts a valid address", () => {
    expect(AddressSchema.safeParse(address).success).toBe(true);
  });

  it("rejects an invalid pincode and phone", () => {
    expect(AddressSchema.safeParse({ ...address, pincode: "012345" }).success).toBe(false);
    expect(AddressSchema.safeParse({ ...address, phone: "12345" }).success).toBe(false);
  });
});

describe("MockPharmacyProvider", () => {
  it("returns not_found for an unknown invoice", async () => {
    const result = await new MockPharmacyProvider().getInvoice("nope");
    expect(result).toEqual({
      ok: false,
      error: { code: "not_found", message: "Invoice not found" },
    });
  });

  it("returns a validated invoice when it exists", async () => {
    const provider = new MockPharmacyProvider({ invoices: [InvoiceSchema.parse(validInvoice)] });
    const result = await provider.getInvoice("INV-1");
    expect(result.ok).toBe(true);
  });

  it("degrades to an unavailable error instead of throwing", async () => {
    const result = await new MockPharmacyProvider({ unavailable: true }).searchMedicines("para");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("unavailable");
  });

  it("searches medicines by name", async () => {
    const result = await new MockPharmacyProvider().searchMedicines("paracetamol");
    expect(result.ok && result.value.length).toBe(1);
  });
});

describe("customer auth schemas", () => {
  it("normalises the email on sign-up", () => {
    const parsed = SignUpSchema.parse({
      fullName: "  Asha Rao ",
      email: " Asha@Example.COM ",
      password: "Sup3rsecret",
    });
    expect(parsed).toEqual({
      fullName: "Asha Rao",
      email: "asha@example.com",
      password: "Sup3rsecret",
    });
  });

  it.each([
    ["short", "Ab1"],
    ["no digit", "Abcdefghi"],
    ["no uppercase", "abcdefg1"],
    ["no lowercase", "ABCDEFG1"],
    ["too long", `Aa1${"x".repeat(70)}`],
  ])("rejects a %s password", (_name, password) => {
    expect(PasswordSchema.safeParse(password).success).toBe(false);
  });

  it("rejects an empty name and a malformed email", () => {
    expect(
      SignUpSchema.safeParse({ fullName: " ", email: "a@b.co", password: "Sup3rsecret" }).success,
    ).toBe(false);
    expect(
      SignUpSchema.safeParse({ fullName: "A", email: "nope", password: "Sup3rsecret" }).success,
    ).toBe(false);
  });

  it("does not apply the password policy on sign-in", () => {
    expect(SignInSchema.safeParse({ email: "a@b.co", password: "old" }).success).toBe(true);
    expect(SignInSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
  });

  it("accepts only a 6 digit code", () => {
    expect(OtpCodeSchema.safeParse("123456").success).toBe(true);
    expect(OtpCodeSchema.safeParse("12345").success).toBe(false);
    expect(OtpCodeSchema.safeParse("12345a").success).toBe(false);
  });
});
