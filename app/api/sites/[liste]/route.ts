import { getSession } from "@/lib/auth";
import { decouvrirFlux } from "@/lib/flux";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Diagnostic : cherche le flux de plusieurs sites (domaines séparés par « __ », 10 au plus), en respectant robots.txt. Réservé à la console (session requise). */
export async function GET(_req: Request, { params }: { params: Promise<{ liste: string }> }) {
  if (!(await getSession())) return Response.json({ erreur: "Connexion à la console requise." }, { status: 401 });
  const { liste } = await params;
  const sites = decodeURIComponent(liste).split("__").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)).slice(0, 10);
  if (!sites.length) return Response.json({ erreur: "/api/sites/exemple.fr__autre.fr" }, { status: 400 });
  const res = await Promise.all(sites.map(async (d) => {
    const r = await Promise.race([decouvrirFlux(d), new Promise<{ url: null; raison: string }>((ok) => setTimeout(() => ok({ url: null, raison: "délai dépassé" }), 22000))]).catch((e) => ({ url: null, raison: String((e as Error).message).slice(0, 100) }));
    return `${d} | ${r.url ?? "aucun"} | ${r.raison}`;
  }));
  return new Response(res.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}
