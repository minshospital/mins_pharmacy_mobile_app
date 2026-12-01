import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { landingPath } from "@/lib/nav";
import { STAFF_ROLES } from "@/lib/roles";

export default async function Home() {
  const { role } = await requireStaff(STAFF_ROLES);
  redirect(landingPath(role));
}
