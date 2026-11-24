import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { RazorpayWebhookSchema, verifyRazorpaySignature } from "./razorpay.ts";

const secret = "test-secret";
const body = JSON.stringify({ event: "payment.captured" });
const sign = (payload: string, key = secret) =>
  createHmac("sha256", key).update(payload).digest("hex");

describe("verifyRazorpaySignature", () => {
  it("accepts a correct signature", () => {
    expect(verifyRazorpaySignature(body, sign(body), secret)).toBe(true);
  });

  it("rejects a signature made with another secret", () => {
    expect(verifyRazorpaySignature(body, sign(body, "other"), secret)).toBe(false);
  });

  it("rejects a changed body", () => {
    expect(verifyRazorpaySignature(`${body} `, sign(body), secret)).toBe(false);
  });

  it("rejects a signature of the wrong length without throwing", () => {
    expect(verifyRazorpaySignature(body, "abc", secret)).toBe(false);
    expect(verifyRazorpaySignature(body, "", secret)).toBe(false);
  });
});

describe("RazorpayWebhookSchema", () => {
  const entity = { id: "pay_1", order_id: "order_1", amount: 5000, currency: "INR" };
  const wrap = (e: Record<string, unknown>) => ({
    event: "payment.captured",
    payload: { payment: { entity: e } },
  });

  it("parses a captured payment", () => {
    expect(RazorpayWebhookSchema.parse(wrap(entity)).payload.payment.entity.amount).toBe(5000);
  });

  it("rejects a fractional amount", () => {
    expect(RazorpayWebhookSchema.safeParse(wrap({ ...entity, amount: 50.5 })).success).toBe(false);
  });

  it("rejects a currency other than INR", () => {
    expect(RazorpayWebhookSchema.safeParse(wrap({ ...entity, currency: "USD" })).success).toBe(
      false,
    );
  });
});
