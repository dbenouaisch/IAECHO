import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { listTenants } from "@/lib/tenants";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  await requireAdmin();
  const t = await listTenants();
  if (t.length) redirect(`/admin/${t[0].slug}`);
  return <main className="main"><p>Aucun client pour l&apos;instant.</p></main>;
}
