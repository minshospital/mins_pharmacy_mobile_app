import { Wordmark } from "@/components/brand";
import { requireStaff } from "@/lib/auth";
import { STAFF_ROLES } from "@/lib/roles";
import { PasswordForm } from "./PasswordForm";

export const dynamic = "force-dynamic";

// Lives outside the (staff) layout, which sends staff here until they set their own password.
export default async function ChangePasswordPage() {
  const { mustChangePassword } = await requireStaff(STAFF_ROLES);
  return (
    <div className="auth-page">
      <main className="login">
        <Wordmark />
        <div>
          <h1>Set your password</h1>
          <p className="muted small">
            {mustChangePassword
              ? "Your account was created with a temporary password. Choose your own to continue."
              : "Choose a new password for your staff account."}
          </p>
        </div>
        <PasswordForm />
      </main>
    </div>
  );
}
