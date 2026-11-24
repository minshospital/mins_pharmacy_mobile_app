import { describe, expect, it } from "vitest";
import {
  ACTOR_ROLES,
  ORDER_STATES,
  allowedNextStates,
  isTerminal,
  transition,
  type ActorRole,
  type OrderState,
} from "./order-state.ts";

const at = new Date("2026-01-01T00:00:00Z");

function attempt(from: OrderState, to: OrderState, role: ActorRole, reason?: string) {
  return transition({
    orderId: "o1",
    from,
    to,
    actor: { id: "u1", role },
    at,
    ...(reason ? { reason } : {}),
  });
}

describe("order state machine", () => {
  it("walks the happy path with the right actors", () => {
    const steps: [OrderState, OrderState, ActorRole][] = [
      ["prescription_submitted", "under_review", "pharmacist"],
      ["under_review", "proforma_sent", "pharmacist"],
      ["proforma_sent", "approved", "customer"],
      ["approved", "invoice_created", "pharmacist"],
      ["invoice_created", "payment_pending", "pharmacist"],
      ["payment_pending", "paid", "system"],
      ["paid", "packing", "packer"],
      ["packing", "out_for_delivery", "packer"],
      ["out_for_delivery", "delivered", "rider"],
    ];
    for (const [from, to, role] of steps) {
      expect(attempt(from, to, role).ok, `${from} -> ${to}`).toBe(true);
    }
  });

  it("records who, when, from and to in the event", () => {
    const result = attempt("proforma_sent", "approved", "customer");
    expect(result).toEqual({
      ok: true,
      event: {
        orderId: "o1",
        from: "proforma_sent",
        to: "approved",
        actor: { id: "u1", role: "customer" },
        at,
      },
    });
  });

  it("rejects every transition not in the table", () => {
    for (const from of ORDER_STATES) {
      const allowed = new Set(allowedNextStates(from));
      for (const to of ORDER_STATES) {
        if (allowed.has(to)) continue;
        const result = attempt(from, to, "admin", "reason");
        expect(result.ok, `${from} -> ${to}`).toBe(false);
        if (!result.ok) expect(result.error.code).toBe("invalid_transition");
      }
    }
  });

  it("never lets an order skip pharmacist review before invoicing", () => {
    for (const from of ORDER_STATES) {
      if (from !== "approved") {
        expect(allowedNextStates(from)).not.toContain("invoice_created");
      }
    }
    expect(attempt("approved", "invoice_created", "customer").ok).toBe(false);
    expect(attempt("approved", "invoice_created", "admin").ok).toBe(false);
  });

  it("only a pharmacist can review a prescription", () => {
    for (const to of ["needs_clarification", "rejected", "proforma_sent"] as const) {
      for (const role of ACTOR_ROLES) {
        const result = attempt("under_review", to, role, "reason");
        expect(result.ok, `${role} -> ${to}`).toBe(role === "pharmacist");
      }
    }
  });

  it("forbids the wrong actor with a typed error", () => {
    const result = attempt("out_for_delivery", "delivered", "customer");
    expect(result).toEqual({
      ok: false,
      error: {
        code: "forbidden_actor",
        from: "out_for_delivery",
        to: "delivered",
        role: "customer",
      },
    });
  });

  it("requires a reason for rejection, clarification and cancellation", () => {
    expect(attempt("under_review", "rejected", "pharmacist").ok).toBe(false);
    expect(attempt("under_review", "rejected", "pharmacist", "   ").ok).toBe(false);
    expect(attempt("under_review", "rejected", "pharmacist", "Unreadable").ok).toBe(true);
    expect(attempt("paid", "cancelled", "admin").ok).toBe(false);
  });

  it("marks end states as terminal", () => {
    expect(isTerminal("delivered")).toBe(true);
    expect(isTerminal("rejected")).toBe(true);
    expect(isTerminal("cancelled")).toBe(true);
    expect(isTerminal("packing")).toBe(false);
  });

  it("allows a failed delivery to be retried", () => {
    expect(attempt("delivery_failed", "out_for_delivery", "admin").ok).toBe(true);
  });
});
