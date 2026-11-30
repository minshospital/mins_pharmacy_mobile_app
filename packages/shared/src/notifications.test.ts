import { describe, expect, it } from "vitest";
import {
  customerNotificationFor,
  CUSTOMER_NOTIFY_STATES,
  dispatchNotifications,
  MAX_NOTIFICATION_ATTEMPTS,
  nextRetryAt,
  type NotificationStore,
  type OutboxItem,
  type PushMessage,
  type PushSender,
  type PushTicket,
} from "./notifications.ts";

const ORDER = "abcdef12-0000-0000-0000-000000000001";
const NOW = new Date("2026-11-30T10:00:00Z");

function item(overrides: Partial<OutboxItem> = {}): OutboxItem {
  return {
    id: "n1",
    orderId: ORDER,
    customerId: "c1",
    toState: "packing",
    attempts: 1,
    ...overrides,
  };
}

interface Recorded {
  sent: string[];
  skipped: [string, string][];
  failed: [string, string, Date | null][];
  removed: string[];
}

function fakeStore(items: OutboxItem[], tokens: Record<string, string[]>) {
  const recorded: Recorded = { sent: [], skipped: [], failed: [], removed: [] };
  const store: NotificationStore = {
    claim: async () => items,
    tokensFor: async (ids) => new Map(ids.map((id) => [id, tokens[id] ?? []])),
    markSent: async (id) => void recorded.sent.push(id),
    markSkipped: async (id, reason) => void recorded.skipped.push([id, reason]),
    markFailed: async (id, error, retryAt) => void recorded.failed.push([id, error, retryAt]),
    removeTokens: async (t) => void recorded.removed.push(...t),
  };
  return { store, recorded };
}

function fakeSender(ticketFor: (m: PushMessage) => PushTicket) {
  const batches: PushMessage[][] = [];
  const sender: PushSender = {
    send: async (messages) => {
      batches.push(messages);
      return messages.map(ticketFor);
    },
  };
  return { sender, batches };
}

const ok = (): PushTicket => ({ status: "ok" });

describe("customerNotificationFor", () => {
  it("names only the short order id", () => {
    expect(customerNotificationFor("out_for_delivery", ORDER)).toEqual({
      title: "Out for delivery",
      body: "Order #ABCDEF12 is on its way. Keep your delivery code ready.",
    });
  });

  it("has a message for every customer-facing state", () => {
    for (const state of CUSTOMER_NOTIFY_STATES) {
      expect(customerNotificationFor(state, ORDER).body).toContain("#ABCDEF12");
    }
  });
});

describe("nextRetryAt", () => {
  it("backs off exponentially and gives up at the cap", () => {
    expect(nextRetryAt(1, NOW)?.toISOString()).toBe("2026-11-30T10:02:00.000Z");
    expect(nextRetryAt(3, NOW)?.toISOString()).toBe("2026-11-30T10:08:00.000Z");
    expect(nextRetryAt(MAX_NOTIFICATION_ATTEMPTS, NOW)).toBeNull();
  });
});

describe("dispatchNotifications", () => {
  it("does nothing when the outbox is empty", async () => {
    const { store } = fakeStore([], {});
    const { sender, batches } = fakeSender(ok);
    expect(await dispatchNotifications({ store, sender })).toEqual({
      sent: 0,
      skipped: 0,
      failed: 0,
      tokensRemoved: 0,
    });
    expect(batches).toHaveLength(0);
  });

  it("sends to every device of the customer and marks the item sent", async () => {
    const { store, recorded } = fakeStore([item()], { c1: ["t1", "t2"] });
    const { sender, batches } = fakeSender(ok);
    const summary = await dispatchNotifications({ store, sender });
    expect(summary.sent).toBe(1);
    expect(recorded.sent).toEqual(["n1"]);
    expect(batches[0]?.map((m) => m.to)).toEqual(["t1", "t2"]);
    expect(batches[0]?.[0]).toMatchObject({
      data: { orderId: ORDER },
      channelId: "order-updates",
    });
  });

  it("skips a customer with no registered device", async () => {
    const { store, recorded } = fakeStore([item()], {});
    const { sender, batches } = fakeSender(ok);
    await dispatchNotifications({ store, sender });
    expect(recorded.skipped).toEqual([["n1", "no_device"]]);
    expect(batches).toHaveLength(0);
  });

  it("skips a state the customer is not told about", async () => {
    const { store, recorded } = fakeStore([item({ toState: "under_review" })], { c1: ["t1"] });
    const { sender } = fakeSender(ok);
    await dispatchNotifications({ store, sender });
    expect(recorded.skipped).toEqual([["n1", "not_customer_facing"]]);
  });

  it("counts one reachable device as sent", async () => {
    const { store, recorded } = fakeStore([item()], { c1: ["t1", "t2"] });
    const { sender } = fakeSender((m) =>
      m.to === "t1" ? { status: "error", message: "boom" } : { status: "ok" },
    );
    await dispatchNotifications({ store, sender });
    expect(recorded.sent).toEqual(["n1"]);
    expect(recorded.failed).toEqual([]);
  });

  it("removes unregistered devices and skips when none are left", async () => {
    const { store, recorded } = fakeStore([item()], { c1: ["dead"] });
    const { sender } = fakeSender(() => ({
      status: "error",
      code: "DeviceNotRegistered",
      message: "gone",
    }));
    const summary = await dispatchNotifications({ store, sender });
    expect(recorded.removed).toEqual(["dead"]);
    expect(recorded.skipped).toEqual([["n1", "no_device"]]);
    expect(summary.tokensRemoved).toBe(1);
  });

  it("schedules a retry when the push service is unreachable", async () => {
    const { store, recorded } = fakeStore([item({ attempts: 2 })], { c1: ["t1"] });
    const sender: PushSender = {
      send: async () => {
        throw new Error("timeout");
      },
    };
    const summary = await dispatchNotifications({ store, sender, now: () => NOW });
    expect(summary.failed).toBe(1);
    expect(recorded.failed).toEqual([["n1", "timeout", new Date("2026-11-30T10:04:00Z")]]);
  });

  it("gives up after the last attempt", async () => {
    const { store, recorded } = fakeStore([item({ attempts: MAX_NOTIFICATION_ATTEMPTS })], {
      c1: ["t1"],
    });
    const { sender } = fakeSender(() => ({ status: "error", message: "rejected" }));
    await dispatchNotifications({ store, sender, now: () => NOW });
    expect(recorded.failed).toEqual([["n1", "rejected", null]]);
  });

  it("sends in batches of at most 100 messages", async () => {
    const items = Array.from({ length: 150 }, (_, i) => item({ id: `n${i}`, customerId: `c${i}` }));
    const tokens = Object.fromEntries(items.map((i) => [i.customerId, [`t-${i.id}`]]));
    const { store, recorded } = fakeStore(items, tokens);
    const { sender, batches } = fakeSender(ok);
    await dispatchNotifications({ store, sender });
    expect(batches.map((b) => b.length)).toEqual([100, 50]);
    expect(recorded.sent).toHaveLength(150);
  });
});
