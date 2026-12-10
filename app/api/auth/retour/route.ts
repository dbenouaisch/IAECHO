import { NextResponse, type NextRequest } from "next/server";
import { ouvrirSessionIamdm } from "@/lib/auth";
import { BASE } from "@/lib/chemin";
import { echangerCodeIamdm, iamdm } from "@/lib/iamdm";
import { suiteSure } from "@/lib/porte-iamdm";
import { COOKIE_ENTREE } from "../connexion/route";

export const dynamic = "force-dynamic";

type Attendu = { etat: string; verificateur: string; suite: string };

/** Retour d'IAMDM : contrôle de l'état, échange du code, ouverture de la session. Tout refus mène à la page de secours. */
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  let attendu: Attendu | null = null;
  try { attendu = JSON.parse(req.cookies.get(COOKIE_ENTREE)?.value ?? "null"); } catch { attendu = null; }
  const fin = (adresse: string) => {
    const r = NextResponse.redirect(adresse);
    r.cookies.delete({ name: COOKIE_ENTREE, path: BASE || "/" });
    return r;
  };
  const echec = (raison: string) => {
    console.warn("Connexion par IAMDM refusée :", raison);
    return fin(`${iamdm.appUrl}/secours?erreur=iamdm`);
  };
  if (!iamdm.actif) return NextResponse.redirect(new URL(`${BASE}/login`, req.url));
  const etat = p.get("etat");
  if (!attendu || !etat || etat !== attendu.etat) return echec("état absent ou différent");
  const code = p.get("code");
  if (!code) return echec(p.get("error") ?? "code absent");
  try {
    await ouvrirSessionIamdm(await echangerCodeIamdm(code, attendu.verificateur));
    return fin(`${iamdm.appUrl}${suiteSure(attendu.suite)}`);
  } catch (e) {
    return echec(e instanceof Error ? e.message : String(e));
  }
}
