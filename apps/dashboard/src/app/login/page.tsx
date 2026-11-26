import { LoginForm } from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <h1>Pharmacy staff sign-in</h1>
      {error === "not_staff" && (
        <p className="alert">This account is not a staff account. Customers use the mobile app.</p>
      )}
      <LoginForm />
    </main>
  );
}
