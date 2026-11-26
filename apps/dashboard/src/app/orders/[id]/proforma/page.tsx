import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { StaffHeader } from "../../../StaffHeader";

export default async function ProformaPlaceholder({ params }: { params: Promise<{ id: string }> }) {
  const { role } = await requireStaff(["pharmacist"]);
  const { id } = await params;
  return (
    <>
      <StaffHeader role={role} />
      <main className="page">
        <h1>Proforma builder</h1>
        <p className="muted">The proforma builder is the next part to be built.</p>
        <Link href={`/orders/${id}`}>← Back to the order</Link>
      </main>
    </>
  );
}
