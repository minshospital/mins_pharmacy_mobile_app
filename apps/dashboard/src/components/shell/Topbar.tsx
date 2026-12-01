"use client";

import { usePathname } from "next/navigation";
import { signOut } from "@/app/login/actions";
import { LogoutIcon, MenuIcon } from "../icons";

const TITLES: readonly [RegExp, string][] = [
  [/^\/overview/, "Overview"],
  [/^\/queue/, "Prescription queue"],
  [/^\/orders\/[^/]+\/proforma/, "Build proforma"],
  [/^\/orders\//, "Order review"],
  [/^\/admin\/staff/, "Staff"],
  [/^\/admin\/settings/, "Delivery settings"],
  [/^\/admin\/access-log/, "Prescription access log"],
  [/^\/admin\/cod/, "COD cash"],
  [/^\/fulfilment/, "Packing and delivery"],
  [/^\/rider/, "My deliveries"],
];

const TODAY = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "long",
  day: "numeric",
  month: "long",
});

function titleFor(pathname: string): string {
  return TITLES.find(([pattern]) => pattern.test(pathname))?.[1] ?? "Dashboard";
}

export function Topbar({ role, onMenu }: { role: string; onMenu: () => void }) {
  const pathname = usePathname();
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button menu-button"
        onClick={onMenu}
        aria-label="Open menu"
      >
        <MenuIcon />
      </button>
      <div className="topbar-title">
        <h1>{titleFor(pathname)}</h1>
        <p className="muted small" suppressHydrationWarning>
          {TODAY.format(new Date())}
        </p>
      </div>
      <div className="user-chip">
        <span className="avatar" aria-hidden="true">
          {role.charAt(0).toUpperCase()}
        </span>
        <span className="user-role">{role}</span>
        <form action={signOut}>
          <button type="submit" className="icon-button" aria-label="Sign out" title="Sign out">
            <LogoutIcon />
          </button>
        </form>
      </div>
    </header>
  );
}
