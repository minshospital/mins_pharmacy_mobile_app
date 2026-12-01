import { describe, expect, it } from "vitest";
import { isActive, landingPath, navSections } from "./nav";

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
      "/admin/cod",
      "/admin/access-log",
    ]);
  });

  it("puts the queue count on the queue link", () => {
    const queue = navSections("pharmacist", 4)[0]?.items.find((i) => i.href === "/queue");
    expect(queue?.badge).toBe(4);
  });
});

describe("role-specific navigation", () => {
  it("gives riders only their deliveries", () => {
    const hrefs = navSections("rider", 0).flatMap((s) => s.items.map((i) => i.href));
    expect(hrefs).toEqual(["/rider"]);
  });

  it("hides the prescription queue from packers", () => {
    const hrefs = navSections("packer", 0).flatMap((s) => s.items.map((i) => i.href));
    expect(hrefs).toEqual(["/fulfilment"]);
  });

  it("lands each role on a page it may open", () => {
    expect(landingPath("rider")).toBe("/rider");
    expect(landingPath("packer")).toBe("/fulfilment");
    expect(landingPath("pharmacist")).toBe("/overview");
    expect(landingPath("admin")).toBe("/overview");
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
