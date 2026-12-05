// The code exists only while the order is with the rider; confirm_delivery deletes it on handover.
export function showsDeliveryCode(status: string): boolean {
  return status === "out_for_delivery";
}
