import type { OrderState } from "./order-state.ts";

// Order changes a customer is told about. Keep in step with private.notify_customer_states
// in the push notifications migration (checked by db-parity.test.ts).
export const CUSTOMER_NOTIFY_STATES = [
  "needs_clarification",
  "rejected",
  "proforma_sent",
  "payment_pending",
  "packing",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
  "cancelled",
] as const satisfies readonly OrderState[];
export type CustomerNotifyState = (typeof CUSTOMER_NOTIFY_STATES)[number];

export function isCustomerNotifyState(state: string): state is CustomerNotifyState {
  return (CUSTOMER_NOTIFY_STATES as readonly string[]).includes(state);
}

// Shown on the lock screen, so it never names medicines, the prescription or the address.
const MESSAGES: Record<CustomerNotifyState, { title: string; body: string }> = {
  needs_clarification: {
    title: "Clearer photo needed",
    body: "The pharmacist needs a clearer prescription photo for order #{id}.",
  },
  rejected: {
    title: "Prescription not accepted",
    body: "The pharmacist could not accept order #{id}. Open the app to see why.",
  },
  proforma_sent: {
    title: "Your quote is ready",
    body: "Review and approve the quote for order #{id}.",
  },
  payment_pending: {
    title: "Invoice ready",
    body: "Choose how to pay for order #{id}.",
  },
  packing: { title: "Packing your order", body: "Order #{id} is being packed." },
  out_for_delivery: {
    title: "Out for delivery",
    body: "Order #{id} is on its way. Keep your delivery code ready.",
  },
  delivered: { title: "Delivered", body: "Order #{id} has been delivered." },
  delivery_failed: {
    title: "Delivery missed",
    body: "We could not deliver order #{id}. We will contact you.",
  },
  cancelled: { title: "Order cancelled", body: "Order #{id} was cancelled." },
};

export function orderShortId(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

export function customerNotificationFor(
  state: CustomerNotifyState,
  orderId: string,
): { title: string; body: string } {
  const message = MESSAGES[state];
  return { title: message.title, body: message.body.replace("{id}", orderShortId(orderId)) };
}

export interface OutboxItem {
  id: string;
  orderId: string;
  customerId: string;
  toState: string;
  // Attempts so far, including the one now being made.
  attempts: number;
}

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: { orderId: string };
  channelId: string;
  sound: "default";
}

export type PushTicket = { status: "ok" } | { status: "error"; code?: string; message: string };

export interface NotificationStore {
  claim(limit: number): Promise<OutboxItem[]>;
  tokensFor(customerIds: string[]): Promise<Map<string, string[]>>;
  markSent(id: string): Promise<void>;
  markSkipped(id: string, reason: string): Promise<void>;
  // retryAt null means give up.
  markFailed(id: string, error: string, retryAt: Date | null): Promise<void>;
  removeTokens(tokens: string[]): Promise<void>;
}

export interface PushSender {
  // Returns one ticket per message, in order. Throws if the push service cannot be reached.
  send(messages: PushMessage[]): Promise<PushTicket[]>;
}

export const ORDER_UPDATES_CHANNEL = "order-updates";
export const MAX_NOTIFICATION_ATTEMPTS = 5;
const PUSH_BATCH_SIZE = 100;
const CLAIM_LIMIT = 200;

export function nextRetryAt(attempts: number, now: Date): Date | null {
  if (attempts >= MAX_NOTIFICATION_ATTEMPTS) return null;
  return new Date(now.getTime() + 2 ** attempts * 60_000);
}

export interface DispatchSummary {
  sent: number;
  skipped: number;
  failed: number;
  tokensRemoved: number;
}

interface Outgoing {
  itemId: string;
  message: PushMessage;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "unknown error";
}

export async function dispatchNotifications(deps: {
  store: NotificationStore;
  sender: PushSender;
  now?: () => Date;
}): Promise<DispatchSummary> {
  const now = deps.now ?? (() => new Date());
  const summary: DispatchSummary = { sent: 0, skipped: 0, failed: 0, tokensRemoved: 0 };
  const items = await deps.store.claim(CLAIM_LIMIT);
  if (items.length === 0) return summary;

  const tokens = await deps.store.tokensFor([...new Set(items.map((i) => i.customerId))]);
  const outgoing: Outgoing[] = [];
  for (const item of items) {
    if (!isCustomerNotifyState(item.toState)) {
      await deps.store.markSkipped(item.id, "not_customer_facing");
      summary.skipped += 1;
      continue;
    }
    const customerTokens = tokens.get(item.customerId) ?? [];
    if (customerTokens.length === 0) {
      await deps.store.markSkipped(item.id, "no_device");
      summary.skipped += 1;
      continue;
    }
    const { title, body } = customerNotificationFor(item.toState, item.orderId);
    for (const token of customerTokens) {
      outgoing.push({
        itemId: item.id,
        message: {
          to: token,
          title,
          body,
          data: { orderId: item.orderId },
          channelId: ORDER_UPDATES_CHANNEL,
          sound: "default",
        },
      });
    }
  }

  const delivered = new Set<string>();
  const errors = new Map<string, string>();
  const deadTokens = new Set<string>();

  for (const batch of chunk(outgoing, PUSH_BATCH_SIZE)) {
    let tickets: PushTicket[];
    try {
      tickets = await deps.sender.send(batch.map((o) => o.message));
    } catch (error) {
      for (const o of batch) errors.set(o.itemId, describeError(error));
      continue;
    }
    batch.forEach((o, index) => {
      const ticket = tickets[index];
      if (ticket?.status === "ok") {
        delivered.add(o.itemId);
        return;
      }
      if (ticket?.code === "DeviceNotRegistered") deadTokens.add(o.message.to);
      errors.set(o.itemId, ticket?.code ?? ticket?.message ?? "no ticket");
    });
  }

  if (deadTokens.size > 0) {
    await deps.store.removeTokens([...deadTokens]);
    summary.tokensRemoved = deadTokens.size;
  }

  const sentTo = new Set(outgoing.map((o) => o.itemId));
  for (const item of items) {
    if (!sentTo.has(item.id)) continue;
    // One reachable device is enough; the customer has been told.
    if (delivered.has(item.id)) {
      await deps.store.markSent(item.id);
      summary.sent += 1;
      continue;
    }
    const error = errors.get(item.id) ?? "unknown error";
    const allDead = (tokens.get(item.customerId) ?? []).every((t) => deadTokens.has(t));
    if (allDead) {
      await deps.store.markSkipped(item.id, "no_device");
      summary.skipped += 1;
      continue;
    }
    await deps.store.markFailed(item.id, error, nextRetryAt(item.attempts, now()));
    summary.failed += 1;
  }

  return summary;
}
