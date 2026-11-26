import Link from "next/link";
import { signOut } from "./login/actions";

export function StaffHeader({ role }: { role: string }) {
  return (
    <header className="topbar">
      <Link href="/queue" className="brand">
        MinsHospital Pharmacy
      </Link>
      <span className="muted">Signed in as {role}</span>
      <form action={signOut}>
        <button type="submit" className="link">
          Sign out
        </button>
      </form>
    </header>
  );
}
