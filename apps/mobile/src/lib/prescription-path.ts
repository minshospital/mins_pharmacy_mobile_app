// The first folder must be the customer id: the storage and table RLS policies check it.
// The index (not a random id) keeps a retried upload writing to the same object.
export function prescriptionPath(customerId: string, orderId: string, index: number): string {
  return `${customerId}/${orderId}/${index}.jpg`;
}

export function pendingPhotoIndexes(
  photoCount: number,
  recordedPaths: readonly string[],
  customerId: string,
  orderId: string,
): number[] {
  const recorded = new Set(recordedPaths);
  const pending: number[] = [];
  for (let i = 0; i < photoCount; i += 1) {
    if (!recorded.has(prescriptionPath(customerId, orderId, i))) pending.push(i);
  }
  return pending;
}
