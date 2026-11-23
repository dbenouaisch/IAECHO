import { lireFlux } from "@/lib/flux";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Diagnostic d'un ou plusieurs flux RSS (statut, nombre d'articles, dernier titre). Aucun secret. */
export async function GET(req: Request) {
  const urls = new URL(req.url).searchParams.getAll("url").slice(0, 10);
  if (!urls.length) return Response.json({ erreur: "?url=…" }, { status: 400 });
  const res = await lireFlux(urls, null);
  return Response.json(res.map((r) => ({ url: r.url, statut: r.statut, erreur: r.erreur, articles: r.articles.length, dernier: r.articles[0] ? { titre: r.articles[0].titre, date: r.articles[0].date } : null })));
}
