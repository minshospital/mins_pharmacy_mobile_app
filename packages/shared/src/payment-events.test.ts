import { describe, expect, it } from "vitest";
import { applyPaymentEvent, type PaymentRecord, type PaymentStore } from "./payment-events.ts";
import type { RazorpayWebhook } from "./razorpay.ts";

function event(name: string, amount = 5000): RazorpayWebhook {
  return {
    event: name,
    payload: {
      payment: { entity: { id: "pay_1", order_id: "order_1", amount, currency: "INR" } },
    },
  };
}

class FakeStore implements PaymentStore {
  payment: PaymentRecord | null = {
    id: "p1",
    orderId: "o1",
    amountPaise: 5000,
    status: "pending",
  };
  orderStatus = "payment_pending";
  paidCalls = 0;
  failMarkPaidOnce = false;

  async findByRazorpayOrderId(): Promise<PaymentRecord | null> {
    return this.payment;
  }
  async settlePending(_id: string, status: "succeeded" | "failed"): Promise<boolean> {
    if (!this.payment || this.payment.status !== "pending") return false;
    this.payment.status = status;
    return true;
  }
  async getOrderStatus(): Promise<string> {
    return this.orderStatus;
  }
  async markOrderPaid(): Promise<void> {
    if (this.failMarkPaidOnce) {
      this.failMarkPaidOnce = false;
      throw new Error("database down");
    }
    this.paidCalls += 1;
    this.orderStatus = "paid";
  }
}

describe("applyPaymentEvent", () => {
  it("marks the order paid on a captured payment", async () => {
    const store = new FakeStore();
    expect(await applyPaymentEvent(store, event("payment.captured"))).toBe("paid");
    expect(store.payment?.status).toBe("succeeded");
    expect(store.paidCalls).toBe(1);
  });

  it("does not pay twice when the same event is delivered again", async () => {
    const store = new FakeStore();
    await applyPaymentEvent(store, event("payment.captured"));
    expect(await applyPaymentEvent(store, event("payment.captured"))).toBe("already_processed");
    expect(store.paidCalls).toBe(1);
  });

  it("finishes the order on retry if the first attempt failed after saving the payment", async () => {
    const store = new FakeStore();
    store.failMarkPaidOnce = true;
    await expect(applyPaymentEvent(store, event("payment.captured"))).rejects.toThrow();
    expect(await applyPaymentEvent(store, event("payment.captured"))).toBe("paid");
    expect(store.orderStatus).toBe("paid");
    expect(store.paidCalls).toBe(1);
  });

  it("rejects an amount that differs from the payment on record", async () => {
    const store = new FakeStore();
    expect(await applyPaymentEvent(store, event("payment.captured", 4000))).toBe("amount_mismatch");
    expect(store.payment?.status).toBe("pending");
    expect(store.paidCalls).toBe(0);
  });

  it("records a failed payment without moving the order", async () => {
    const store = new FakeStore();
    expect(await applyPaymentEvent(store, event("payment.failed"))).toBe("failed_recorded");
    expect(store.orderStatus).toBe("payment_pending");
  });

  it("ignores other events and unknown payments", async () => {
    const store = new FakeStore();
    expect(await applyPaymentEvent(store, event("refund.created"))).toBe("ignored_event");
    store.payment = null;
    expect(await applyPaymentEvent(store, event("payment.captured"))).toBe("unknown_payment");
  });
});
