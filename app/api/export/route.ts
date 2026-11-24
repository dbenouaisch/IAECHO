import { getSession } from "@/lib/auth";
import { tenantBySlug } from "@/lib/config";
import { ensureSchema } from "@/lib/db";
import { exporter } from "@/lib/sauvegarde";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Téléchargement de la sauvegarde complète d'un client (réservé à une session ouverte sur la console). */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("client") ?? "";
  const s = await getSession();
  if (!s || (s.role === "client" && s.slug !== slug)) return new Response("Accès refusé", { status: 401 });
  await ensureSchema();
  const t = await tenantBySlug(slug);
  if (!t) return new Response("Client inconnu", { status: 404 });
  const data = await exporter(t);
  const jour = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="echo-sauvegarde-${t.slug}-${jour}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
