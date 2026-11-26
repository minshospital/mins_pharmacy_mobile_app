import Link from "next/link";

export default function ForbiddenPage() {
  return (
    <main className="login">
      <h1>Not allowed</h1>
      <p>Your role does not have access to this page.</p>
      <Link href="/queue">Back to the queue</Link>
    </main>
  );
}
