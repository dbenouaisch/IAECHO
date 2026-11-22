import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const s = await requireAdmin();
  redirect(s.role === "client" ? `/admin/${s.slug}` : "/admin/clients");
}
