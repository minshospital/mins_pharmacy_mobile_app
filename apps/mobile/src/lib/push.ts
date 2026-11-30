import { z } from "zod";

export type PermissionState = "granted" | "denied" | "undetermined";

// Ask only once the customer has an order worth hearing about, and never nag after a choice.
export function shouldAskForPush(input: {
  permission: PermissionState;
  hasOrder: boolean;
  alreadyAsked: boolean;
}): boolean {
  return input.permission === "undetermined" && input.hasOrder && !input.alreadyAsked;
}

const NotificationDataSchema = z.object({ orderId: z.string().uuid() });

// Notification data arrives from outside the app, so it is validated like a deep link.
export function orderRouteFromNotification(data: unknown): `/orders/${string}` | null {
  const parsed = NotificationDataSchema.safeParse(data);
  return parsed.success ? `/orders/${parsed.data.orderId}` : null;
}

export function pushPlatform(os: string): "android" | "ios" | null {
  return os === "android" || os === "ios" ? os : null;
}
