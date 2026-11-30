"use client";

import { useState, type ReactNode } from "react";
import type { StaffRole } from "@/lib/roles";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

interface AppShellProps {
  role: StaffRole;
  queueCount: number;
  children: ReactNode;
}

export function AppShell({ role, queueCount, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);

  return (
    <div className="app" data-menu-open={menuOpen || undefined}>
      <Sidebar role={role} queueCount={queueCount} onNavigate={close} />
      <div className="scrim" onClick={close} aria-hidden="true" />
      <div className="app-main">
        <Topbar role={role} onMenu={() => setMenuOpen(true)} />
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
