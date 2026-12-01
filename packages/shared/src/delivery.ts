import { z } from "zod";

export const DELIVERY_CODE_PATTERN = /^[0-9]{4}$/;

export const ConfirmDeliveryInputSchema = z.object({
  orderId: z.string().uuid(),
  code: z.string().trim().regex(DELIVERY_CODE_PATTERN, "Enter the 4-digit code from the customer"),
  codCollectedPaise: z.number().int().nonnegative(),
});
export type ConfirmDeliveryInput = z.infer<typeof ConfirmDeliveryInputSchema>;

export const MarkDeliveryFailedInputSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3, "Say why the delivery failed").max(300),
});
export type MarkDeliveryFailedInput = z.infer<typeof MarkDeliveryFailedInputSchema>;

export const AssignRiderInputSchema = z.object({
  orderId: z.string().uuid(),
  riderId: z.string().uuid(),
});
export type AssignRiderInput = z.infer<typeof AssignRiderInputSchema>;

export const CodHandoverInputSchema = z.object({
  riderId: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type CodHandoverInput = z.infer<typeof CodHandoverInputSchema>;

// What confirm_delivery returns when it does not raise.
export const ConfirmDeliveryOutcomeSchema = z.enum(["delivered", "wrong_code", "locked"]);
export type ConfirmDeliveryOutcome = z.infer<typeof ConfirmDeliveryOutcomeSchema>;

// Error codes raised by the delivery RPCs, mapped to messages staff can act on.
const DELIVERY_ERROR_MESSAGES: Record<string, string> = {
  forbidden_actor: "You are not allowed to do this for this order.",
  invalid_transition: "This order is not at the right step for that action.",
  rider_not_assigned: "Assign a rider before dispatching.",
  not_a_rider: "That person is not a rider.",
  otp_not_issued: "This order has no delivery code. Ask the pharmacy to dispatch it again.",
  otp_required: "The customer's delivery code is needed to complete delivery.",
  cod_amount_mismatch: "The cash collected must match the amount due.",
  reason_required: "Give a reason.",
  nothing_to_hand_in: "No cash was collected by this rider on that day.",
  order_not_found: "Order not found.",
};

export function deliveryErrorMessage(code: string): string {
  return DELIVERY_ERROR_MESSAGES[code] ?? "Something went wrong. Please try again.";
}

export function confirmOutcomeMessage(outcome: ConfirmDeliveryOutcome): string {
  switch (outcome) {
    case "delivered":
      return "Delivered.";
    case "wrong_code":
      return "That code is wrong. Check it with the customer.";
    case "locked":
      return "Too many wrong codes. Mark the delivery failed and call the pharmacy.";
  }
}
