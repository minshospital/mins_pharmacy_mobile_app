"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PHARMACY_INFO } from "@/lib/pharmacy-info";
import { Wordmark } from "../brand";
import { isActive, navSections, type NavIcon } from "@/lib/nav";
import type { StaffRole } from "@/lib/roles";
import {
  BoxIcon,
  GridIcon,
  InboxIcon,
  SettingsIcon,
  ShieldIcon,
  TruckIcon,
  UsersIcon,
} from "../icons";

const ICONS: Record<NavIcon, ReactNode> = {
  grid: <GridIcon />,
  inbox: <InboxIcon />,
  box: <BoxIcon />,
  truck: <TruckIcon />,
  users: <UsersIcon />,
  settings: <SettingsIcon />,
  shield: <ShieldIcon />,
};

export function Sidebar({
  role,
  queueCount,
  onNavigate,
}: {
  role: StaffRole;
  queueCount: number;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const sections = navSections(role, queueCount);

  return (
    <nav className="sidebar" aria-label="Main">
      <Link href="/overview" className="sidebar-brand" onClick={onNavigate}>
        <Wordmark />
      </Link>

      <div className="sidebar-sections">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="nav-title">{section.title}</p>
            <ul className="nav-list">
              {section.items.map((item) => (
                <li key={item.label}>
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="nav-item"
                      aria-current={isActive(pathname, item) ? "page" : undefined}
                      onClick={onNavigate}
                    >
                      {ICONS[item.icon]}
                      <span>{item.label}</span>
                      {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
                    </Link>
                  ) : (
                    <span className="nav-item nav-soon" aria-disabled="true">
                      {ICONS[item.icon]}
                      <span>{item.label}</span>
                      <span className="soon-tag">Soon</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="sidebar-foot">
        <ShieldIcon />
        <div>
          <p>Licence No. {PHARMACY_INFO.licenceNumber}</p>
          <p>{PHARMACY_INFO.pharmacist}</p>
        </div>
      </div>
    </nav>
  );
}
