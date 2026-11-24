import { ensureSchema } from "@/lib/db";
import { lireEtRediriger } from "@/lib/lectures";
import { publicBase } from "@/lib/avis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lien d'article du bulletin : note l'ouverture puis renvoie aussitôt vers l'article. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let cible = publicBase();
  try {
    await ensureSchema();
    if (/^[A-Za-z0-9_-]{6,40}$/.test(id)) cible = await lireEtRediriger(id, req.headers.get("user-agent") ?? "");
  } catch (e) { console.error("lien", e); }
  return new Response(null, { status: 302, headers: { Location: cible, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } });
}

/** Les vérifications automatiques (HEAD) sont redirigées sans être comptées. */
export async function HEAD(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return new Response(null, { status: 302, headers: { Location: publicBase(), "Cache-Control": "no-store" } });
}
