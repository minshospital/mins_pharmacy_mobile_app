import { describe, expect, it } from "vitest";
import { isActive, navSections } from "./nav";

describe("navSections", () => {
  it("shows the Admin section only to admins", () => {
    expect(navSections("admin", 0).map((s) => s.title)).toContain("Admin");
    for (const role of ["pharmacist", "packer", "rider"] as const) {
      expect(navSections(role, 0).map((s) => s.title)).not.toContain("Admin");
    }
  });

  it("links every admin item to an /admin page", () => {
    const admin = navSections("admin", 0).find((s) => s.title === "Admin");
    expect(admin?.items.map((i) => i.href)).toEqual([
      "/admin/staff",
      "/admin/settings",
      "/admin/access-log",
    ]);
  });

  it("puts the queue count on the queue link", () => {
    const queue = navSections("pharmacist", 4)[0]?.items.find((i) => i.href === "/queue");
    expect(queue?.badge).toBe(4);
  });
});

describe("isActive", () => {
  const queue = { label: "Queue", icon: "inbox", href: "/queue", matches: ["/orders"] } as const;

  it("matches the href, its children and extra prefixes", () => {
    expect(isActive("/queue", queue)).toBe(true);
    expect(isActive("/orders/abc", queue)).toBe(true);
    expect(isActive("/queued", queue)).toBe(false);
  });
});
