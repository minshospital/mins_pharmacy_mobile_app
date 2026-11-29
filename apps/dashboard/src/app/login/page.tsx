import { Wordmark } from "@/components/brand";
import { PHARMACY_INFO } from "@/lib/pharmacy-info";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="auth-page">
      <main className="login">
        <Wordmark />
        <div>
          <h1>Staff sign-in</h1>
          <p className="muted small">{PHARMACY_INFO.tagline}</p>
        </div>
        {error === "not_staff" && (
          <p className="alert">
            This account is not a staff account. Customers use the mobile app.
          </p>
        )}
        <LoginForm />
      </main>
      <p className="auth-foot muted small">
        Licence No. {PHARMACY_INFO.licenceNumber} · {PHARMACY_INFO.pharmacist}
      </p>
    </div>
  );
}
