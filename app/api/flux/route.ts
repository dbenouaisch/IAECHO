import { getSession } from "@/lib/auth";
import { decouvrirFlux, lireFlux } from "@/lib/flux";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Diagnostic. ?url=<flux> : statut, nombre d'articles, dernier titre.
 * ?site=<domaine> (10 au plus) : cherche le flux d'un site, en respectant robots.txt. Réservé à la console (session requise).
 */
export async function GET(req: Request) {
  if (!(await getSession())) return Response.json({ erreur: "Connexion à la console requise." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const sites = sp.getAll("site").flatMap((x) => x.split(",")).map((x) => x.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase()).filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)).slice(0, 10);
  if (sites.length) {
    return Response.json(await Promise.all(sites.map(async (d) => {
      const r = await Promise.race([decouvrirFlux(d), new Promise<{ url: null; raison: string }>((ok) => setTimeout(() => ok({ url: null, raison: "délai dépassé" }), 40000))]).catch((e) => ({ url: null, raison: String((e as Error).message).slice(0, 100) }));
      return { site: d, flux: r.url, resultat: r.raison };
    })));
  }
  const urls = sp.getAll("url").slice(0, 10);
  if (!urls.length) return Response.json({ erreur: "?url=… ou ?site=…" }, { status: 400 });
  const res = await lireFlux(urls, null);
  return Response.json(res.map((r) => ({ url: r.url, statut: r.statut, erreur: r.erreur, articles: r.articles.length, dernier: r.articles[0] ? { titre: r.articles[0].titre, date: r.articles[0].date } : null })));
}
