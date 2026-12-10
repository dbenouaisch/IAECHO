/**
 * Les appels d'Echo à la porte d'IAMDM, de serveur à serveur : échange du code d'entrée, revérification du suivi.
 * Le secret d'application part dans le corps de la requête, jamais dans une adresse ni un journal.
 * Sans IAMDM_URL ni IAMDM_ENTREE_SECRET (Vercel, développement), la porte est éteinte : Echo garde sa connexion propre.
 */
import { estEntree, type EntreeIamdm, type Verification } from "./porte-iamdm";

const sansBarre = (v: string | undefined) => (v || "").trim().replace(/\/+$/, "");

export const iamdm = {
  /** La porte est-elle réglée ? Il faut l'adresse d'IAMDM, le secret de l'application et l'adresse publique d'Echo. */
  get actif() { return !!(this.interne && this.secret && this.appUrl); },
  /** Adresse d'IAMDM pour les appels de serveur à serveur (réseau Docker sur le VPS). */
  get interne() { return sansBarre(process.env.IAMDM_URL); },
  /** Adresse d'IAMDM vue du navigateur : par défaut la même origine qu'Echo (https://DOMAINE). */
  get publique() { return sansBarre(process.env.IAMDM_URL_PUBLIQUE) || (this.appUrl ? new URL(this.appUrl).origin : ""); },
  /** Code d'Echo dans IAMDM (Administration › Applications). */
  get application() { return (process.env.IAMDM_APPLICATION || "echo").trim(); },
  get secret() { return (process.env.IAMDM_ENTREE_SECRET || "").trim(); },
  /** Adresse publique d'Echo, préfixe compris (https://DOMAINE/echo). */
  get appUrl() { return sansBarre(process.env.ECHO_PUBLIC_URL); },
  /** Client d'Echo dont les comptes sont dans IAMDM (les autres clients gardent leur connexion à part). */
  get client() { return (process.env.IAMDM_CLIENT || "ideal-audition").trim(); },
};

async function appeler(chemin: "jeton" | "verifier", corps: Record<string, string>): Promise<{ statut: number; corps: unknown }> {
  const r = await fetch(`${iamdm.interne}/api/entree/${chemin}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(5000),
    body: JSON.stringify({ application: iamdm.application, secret: iamdm.secret, ...corps }),
  });
  return { statut: r.status, corps: await r.json().catch(() => null) };
}

/** Échange le code reçu au retour contre le profil et le suivi. Lève une erreur lisible (sans secret) en cas de refus. */
export async function echangerCodeIamdm(code: string, verificateur: string): Promise<EntreeIamdm> {
  const r = await appeler("jeton", { code, verificateur });
  if (r.statut === 200 && estEntree(r.corps)) return r.corps;
  throw new Error(`IAMDM a refusé le code (${r.statut} : ${(r.corps as { erreur?: string } | null)?.erreur ?? "réponse inattendue"}).`);
}

/** Revérifie un suivi : « ok » avec le profil du moment, « refuse » (accès retiré, compte désactivé…), ou « injoignable ». */
export async function verifierSuiviIamdm(suivi: string): Promise<{ v: Exclude<Verification, "ok"> } | { v: "ok"; entree: EntreeIamdm }> {
  try {
    const r = await appeler("verifier", { suivi });
    if (r.statut === 200 && estEntree(r.corps)) return { v: "ok", entree: r.corps };
    if (r.statut === 403) return { v: "refuse" };
    // 401 (secret faux), 429 (frein), 5xx : un souci de réglage ou de service, pas une décision sur la personne.
    console.error(`IAMDM, revérification : réponse ${r.statut}.`);
    return { v: "injoignable" };
  } catch (e) {
    console.error("IAMDM injoignable :", e instanceof Error ? e.message : e);
    return { v: "injoignable" };
  }
}
