import { redirect } from "next/navigation";
import { requireTenantAccess } from "@/lib/auth";
import { peutModifier } from "@/lib/comptes-regles";

// Toutes les pages sauf le tableau de bord : un profil en consultation seule n'y a pas accès.
export default async function PagesCompletes({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await requireTenantAccess(slug);
  if (!peutModifier(session)) redirect(`/admin/${slug}`);
  return <>{children}</>;
}
