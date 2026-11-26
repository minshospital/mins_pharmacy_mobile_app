import { describe, expect, it } from "vitest";
import { SendProformaInputSchema } from "./schemas.ts";

const orderId = "20000000-0000-4000-8000-00000000000a";

describe("SendProformaInputSchema", () => {
  it("accepts medicines, quantities and an optional substitute note", () => {
    const parsed = SendProformaInputSchema.parse({
      orderId,
      lines: [
        { medicineId: "med-1", quantity: 2 },
        { medicineId: "med-2", quantity: 1, substituteFor: "  Crocin 500  " },
      ],
    });
    expect(parsed.lines[1]?.substituteFor).toBe("Crocin 500");
  });

  it("rejects an empty proforma", () => {
    expect(SendProformaInputSchema.safeParse({ orderId, lines: [] }).success).toBe(false);
  });

  it("rejects more than 50 lines", () => {
    const lines = Array.from({ length: 51 }, (_, i) => ({ medicineId: `m${i}`, quantity: 1 }));
    expect(SendProformaInputSchema.safeParse({ orderId, lines }).success).toBe(false);
  });

  it.each([0, -1, 1.5, 1000])("rejects quantity %s", (quantity) => {
    expect(
      SendProformaInputSchema.safeParse({ orderId, lines: [{ medicineId: "m", quantity }] })
        .success,
    ).toBe(false);
  });

  it("rejects the same medicine twice", () => {
    const result = SendProformaInputSchema.safeParse({
      orderId,
      lines: [
        { medicineId: "m", quantity: 1 },
        { medicineId: "m", quantity: 2 },
      ],
    });
    expect(result.success).toBe(false);
  });

  it("does not accept a client price", () => {
    const parsed = SendProformaInputSchema.parse({
      orderId,
      lines: [{ medicineId: "m", quantity: 1, unitPricePaise: 1 }],
    });
    expect(parsed.lines[0]).not.toHaveProperty("unitPricePaise");
  });
});
