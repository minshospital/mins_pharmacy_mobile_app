import type { StatusTone } from "../lib/order-status";

export const colors = {
  primary: "#0B7A4B",
  primaryDark: "#06603A",
  primaryLight: "#2FA36B",
  mint: "#E8F5EE",
  mintStrong: "#CDEBDA",
  page: "#F6FBF8",
  surface: "#FFFFFF",
  text: "#14231C",
  muted: "#6B7A72",
  faint: "#A9B5AE",
  border: "#E3ECE7",
  danger: "#B00020",
  dangerSoft: "#FDE8E8",
  info: "#2F6FDB",
  infoSoft: "#E6F0FF",
  warning: "#C77800",
  warningSoft: "#FFF1DB",
  white: "#FFFFFF",
} as const;

export const toneColors: Record<StatusTone, { fg: string; bg: string }> = {
  success: { fg: colors.primary, bg: colors.mintStrong },
  info: { fg: colors.info, bg: colors.infoSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const type = {
  hero: { fontSize: 26, fontWeight: "700" },
  title: { fontSize: 20, fontWeight: "700" },
  heading: { fontSize: 18, fontWeight: "700" },
  body: { fontSize: 16, fontWeight: "400" },
  bodyStrong: { fontSize: 16, fontWeight: "600" },
  small: { fontSize: 14, fontWeight: "400" },
  caption: { fontSize: 12, fontWeight: "400" },
} as const;

export const shadow = {
  shadowColor: "#0B3D27",
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
} as const;

// Placeholder values until the pharmacy confirms them (see CLAUDE.md open questions).
export const PHARMACY_INFO = {
  name: "Mins Hospital Pharmacy",
  tagline: "Your Health. Our Priority",
  licenceNumber: "12345",
  pharmacist: "Dr. A. Kumar, B.Pharm",
  phone: "+91 98765 43210",
  address: "Mins Hospital, Bangalore",
} as const;
