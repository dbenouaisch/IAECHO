import { tenantBySlug, working } from "@/lib/config";
import { saveIdentite } from "../../../actions";
import IdentiteForm from "./IdentiteForm";

export const dynamic = "force-dynamic";

export default async function Identite({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const t = (await tenantBySlug(slug))!;
  const { v } = await working(t.id);
  const cfg = v?.data ?? {};
  return <IdentiteForm slug={slug} cfg={cfg} action={saveIdentite} entreprise={cfg.entreprise?.nom || t.nom} />;
}
