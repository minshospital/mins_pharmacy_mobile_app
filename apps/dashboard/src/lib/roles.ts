export const STAFF_ROLES = ["pharmacist", "packer", "rider", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export type RoleCheck =
  { ok: true; role: StaffRole } | { ok: false; reason: "not_staff" | "forbidden" };

export function isStaffRole(role: unknown): role is StaffRole {
  return typeof role === "string" && (STAFF_ROLES as readonly string[]).includes(role);
}

export function checkRole(role: unknown, allowed: readonly StaffRole[]): RoleCheck {
  if (!isStaffRole(role)) return { ok: false, reason: "not_staff" };
  if (!allowed.includes(role)) return { ok: false, reason: "forbidden" };
  return { ok: true, role };
}
