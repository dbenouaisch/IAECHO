import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { BASE } from "@/lib/chemin";
import { randomToken } from "@/lib/crypto";
import { iamdm } from "@/lib/iamdm";
import { adresseEntree, suiteSure } from "@/lib/porte-iamdm";

export const dynamic = "force-dynamic";

/** Cookie de quelques minutes, le temps de l'aller-retour par la porte d'IAMDM (état et vérificateur PKCE). */
export const COOKIE_ENTREE = "echo_entree";

/** Envoie vers la porte d'entrée d'IAMDM, avec code + PKCE. Porte éteinte : la connexion propre à Echo. */
export async function GET(req: NextRequest) {
  if (!iamdm.actif) return NextResponse.redirect(new URL(`${BASE}/login`, req.url));
  const suite = suiteSure(req.nextUrl.searchParams.get("suite"));
  const etat = randomToken(32), verificateur = randomToken(48);
  const defi = createHash("sha256").update(verificateur).digest("base64url");
  const r = NextResponse.redirect(adresseEntree({ iamdm: iamdm.publique, application: iamdm.application, appUrl: iamdm.appUrl, defi, etat }));
  r.cookies.set(COOKIE_ENTREE, JSON.stringify({ etat, verificateur, suite }), { httpOnly: true, secure: true, sameSite: "lax", path: BASE || "/", maxAge: 600 });
  return r;
}
