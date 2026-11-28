import { z } from "zod";

const IndianMobile = z.string().regex(/^[6-9][0-9]{9}$/);

export function toE164(input: string): string | null {
  const digits = input.replace(/\D/g, "").replace(/^(91)?0?/, "");
  const parsed = IndianMobile.safeParse(digits);
  return parsed.success ? `+91${parsed.data}` : null;
}

// Shows +919876543210 as +91 98765 43210; anything else is returned unchanged.
export function formatIndianPhone(phone: string | null): string | null {
  const match = phone?.replace(/\s/g, "").match(/^\+?91(\d{5})(\d{5})$/);
  return match ? `+91 ${match[1]} ${match[2]}` : phone;
}
