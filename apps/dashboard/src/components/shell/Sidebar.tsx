"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PHARMACY_INFO } from "@/lib/pharmacy-info";
import { Wordmark } from "../brand";
import { BoxIcon, GridIcon, InboxIcon, SettingsIcon, ShieldIcon, TruckIcon } from "../icons";

interface NavLink {
  label: string;
  icon: ReactNode;
  href?: string;
  // Paths that should highlight this item besides href itself.
  matches?: readonly string[];
  badge?: number;
}

function isActive(pathname: string, item: NavLink): boolean {
  const prefixes = [item.href, ...(item.matches ?? [])].filter(Boolean) as string[];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function Sidebar({
  queueCount,
  onNavigate,
}: {
  queueCount: number;
  onNavigate: () => void;
}) {
  const pathname = usePathname();
  const sections: { title: string; items: NavLink[] }[] = [
    {
      title: "Work",
      items: [
        { label: "Overview", icon: <GridIcon />, href: "/overview" },
        {
          label: "Prescription queue",
          icon: <InboxIcon />,
          href: "/queue",
          matches: ["/orders"],
          badge: queueCount,
        },
      ],
    },
    {
      title: "Fulfilment",
      items: [
        { label: "Packing", icon: <BoxIcon /> },
        { label: "Delivery", icon: <TruckIcon /> },
      ],
    },
    { title: "Admin", items: [{ label: "Staff & settings", icon: <SettingsIcon /> }] },
  ];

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
                      {item.icon}
                      <span>{item.label}</span>
                      {item.badge ? <span className="nav-badge">{item.badge}</span> : null}
                    </Link>
                  ) : (
                    <span className="nav-item nav-soon" aria-disabled="true">
                      {item.icon}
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
