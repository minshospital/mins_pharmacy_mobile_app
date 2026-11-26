import "server-only";

// The single server log sink. Callers pass an operation name and an error code only,
// never prescription paths, signed URLs, phone numbers, addresses or tokens.
export function logServerError(operation: string, code: string): void {
  // eslint-disable-next-line no-console -- server-side error log, no personal data
  console.error(JSON.stringify({ level: "error", operation, code, at: new Date().toISOString() }));
}
