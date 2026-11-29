import Link from "next/link";
import { Wordmark } from "@/components/brand";

export default function ForbiddenPage() {
  return (
    <div className="auth-page">
      <main className="login">
        <Wordmark />
        <h1>Not allowed</h1>
        <p className="muted">Your role does not have access to this page.</p>
        <Link href="/overview" className="button primary">
          Back to the dashboard
        </Link>
      </main>
    </div>
  );
}
