import { getStatus } from "@/lib/status";
import { vue } from "@/lib/themes";
import { sql } from "@/lib/db";
import { lireFlux } from "@/lib/flux";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Diagnostic des flux RSS (état et nombre d'articles seulement, sans contenu), mis en cache 10 minutes. */
let cache: { t: number; data: unknown } | null = null;

async function diagnosticFlux() {
  if (cache && Date.now() - cache.t < 10 * 60e3) return cache.data;
  const rows = (await sql()`SELECT t.slug, c.data FROM tenants t
    JOIN LATERAL (SELECT data FROM configs WHERE tenant_id = t.id AND statut = 'publie' ORDER BY version DESC LIMIT 1) c ON true
    WHERE t.actif`) as { slug: string; data: { themes?: { actif?: boolean; sources_rss?: string[] }[] } }[];
  const data = await Promise.all(rows.map(async (r) => {
    const urls = vue(r.data as Record<string, unknown>).sources.filter((x) => x.actif).map((x) => x.url);
    const res = await lireFlux(urls, null);
    return {
      client: r.slug,
      flux_lisibles: `${res.filter((x) => x.statut === "ok").length}/${res.length}`,
      flux: res.map((x) => ({ url: x.url, statut: x.statut, erreur: x.erreur, articles: x.articles.length, plus_recent: x.articles.map((a) => a.date).filter(Boolean).sort().pop() ?? null })),
    };
  }));
  cache = { t: Date.now(), data };
  return data;
}

export async function GET(req: Request) {
  const status = await getStatus();
  if (new URL(req.url).searchParams.get("flux") === "1") return Response.json({ ...status, sources: await diagnosticFlux() });
  return Response.json(status);
}
