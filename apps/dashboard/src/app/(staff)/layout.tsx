import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { requireStaff } from "@/lib/auth";
import { logServerError } from "@/lib/log";
import { countQueue, DataError } from "@/lib/orders";
import { STAFF_ROLES } from "@/lib/roles";

// Pages still run their own requireStaff with the roles they allow; this only feeds the shell.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const { supabase, role } = await requireStaff(STAFF_ROLES);
  const queueCount = await countQueue(supabase).catch((error: unknown) => {
    logServerError("shell.countQueue", error instanceof DataError ? error.code : "unknown");
    return 0;
  });

  return (
    <AppShell role={role} queueCount={queueCount}>
      {children}
    </AppShell>
  );
}
