import { z } from "zod";

export const ACCESS_LOG_PAGE_SIZE = 50;

const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export interface AccessLogFilters {
  from?: string;
  to?: string;
  viewerId?: string;
  page: number;
}

// Search params arrive as untrusted strings; anything invalid is simply dropped.
export function parseAccessLogFilters(
  params: Record<string, string | string[] | undefined>,
): AccessLogFilters {
  const one = (key: string) => {
    const value = params[key];
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const from = DateSchema.safeParse(one("from"));
  const to = DateSchema.safeParse(one("to"));
  const viewer = z.string().uuid().safeParse(one("viewer"));
  const page = z.coerce.number().int().min(1).max(10_000).safeParse(one("page"));
  return {
    ...(from.success ? { from: from.data } : {}),
    ...(to.success ? { to: to.data } : {}),
    ...(viewer.success ? { viewerId: viewer.data } : {}),
    page: page.success ? page.data : 1,
  };
}

// Staff pick dates in IST; the log stores UTC. Returns [start, end) as ISO instants.
export function istDayBounds(filters: Pick<AccessLogFilters, "from" | "to">): {
  start?: string;
  end?: string;
} {
  const start = filters.from ? new Date(`${filters.from}T00:00:00+05:30`) : undefined;
  const end = filters.to ? new Date(`${filters.to}T00:00:00+05:30`) : undefined;
  if (end) end.setUTCDate(end.getUTCDate() + 1);
  return {
    ...(start && !Number.isNaN(start.getTime()) ? { start: start.toISOString() } : {}),
    ...(end && !Number.isNaN(end.getTime()) ? { end: end.toISOString() } : {}),
  };
}

export function pageRange(page: number): { from: number; to: number } {
  const from = (page - 1) * ACCESS_LOG_PAGE_SIZE;
  return { from, to: from + ACCESS_LOG_PAGE_SIZE - 1 };
}
