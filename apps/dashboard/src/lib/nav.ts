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

// Where each role lands after signing in: the first page it is allowed to open.
export function landingPath(role: StaffRole): string {
  if (role === "rider") return "/rider";
  if (role === "packer") return "/fulfilment";
  return "/overview";
}

// Hiding links is a convenience only; every page checks the role on the server.
export function navSections(role: StaffRole, queueCount: number): NavSection[] {
  if (role === "rider") {
    return [
      { title: "Delivery", items: [{ label: "My deliveries", icon: "truck", href: "/rider" }] },
    ];
  }
  const sections: NavSection[] = [];
  if (role !== "packer") {
    sections.push({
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
    });
  }
  sections.push({
    title: "Fulfilment",
    items: [{ label: "Packing and delivery", icon: "box", href: "/fulfilment" }],
  });
  if (role === "admin") {
    sections.push({
      title: "Admin",
      items: [
        { label: "Staff", icon: "users", href: "/admin/staff" },
        { label: "Delivery settings", icon: "settings", href: "/admin/settings" },
        { label: "COD cash", icon: "truck", href: "/admin/cod" },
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
