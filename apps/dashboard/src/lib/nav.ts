import type { StaffRole } from "./roles";

export type NavIcon = "grid" | "inbox" | "box" | "truck" | "users" | "settings" | "shield";

export interface NavLink {
  label: string;
  icon: NavIcon;
  href?: string;
  // Paths that should highlight this item besides href itself.
  matches?: readonly string[];
  badge?: number;
}

export interface NavSection {
  title: string;
  items: NavLink[];
}

// Hiding links is a convenience only; every admin page checks the role on the server.
export function navSections(role: StaffRole, queueCount: number): NavSection[] {
  const sections: NavSection[] = [
    {
      title: "Work",
      items: [
        { label: "Overview", icon: "grid", href: "/overview" },
        {
          label: "Prescription queue",
          icon: "inbox",
          href: "/queue",
          matches: ["/orders"],
          badge: queueCount,
        },
      ],
    },
    {
      title: "Fulfilment",
      items: [
        { label: "Packing", icon: "box" },
        { label: "Delivery", icon: "truck" },
      ],
    },
  ];
  if (role === "admin") {
    sections.push({
      title: "Admin",
      items: [
        { label: "Staff", icon: "users", href: "/admin/staff" },
        { label: "Delivery settings", icon: "settings", href: "/admin/settings" },
        { label: "Access log", icon: "shield", href: "/admin/access-log" },
      ],
    });
  }
  return sections;
}

export function isActive(pathname: string, item: NavLink): boolean {
  const prefixes = [item.href, ...(item.matches ?? [])].filter(
    (p): p is string => typeof p === "string",
  );
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
