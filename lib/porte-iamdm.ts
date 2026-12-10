/**
 * Connexion par IAMDM (la porte d'entrée des applications), en fonctions pures : profil d'Echo selon le rôle reçu,
 * adresses d'entrée et de sortie, rythme de revérification. Sans base ni réseau. Même protocole que dans AFNOR.
 */

/** Echo revérifie auprès d'IAMDM au plus une fois par minute. */
export const REVERIFICATION_MS = 60_000;
/** Si IAMDM ne répond pas, la session tient encore 15 minutes après la dernière vérification réussie. */
export const TOLERANCE_MS = 15 * 60_000;

/** Cookie de quelques minutes, le temps de l'aller-retour par la porte d'IAMDM (état et vérificateur PKCE). */
export const COOKIE_ENTREE = "echo_entree";

export type Verification = "ok" | "refuse" | "injoignable";

/** Ce qu'IAMDM renvoie à l'échange du code et à chaque revérification. */
export type EntreeIamdm = { compte: { id: number; nom: string; email: string | null }; role: string; centres: number[]; suivi: string };

export const estEntree = (x: unknown): x is EntreeIamdm => {
  const e = x as EntreeIamdm;
  return !!e && typeof e.compte?.id === "number" && typeof e.compte.nom === "string" && typeof e.role === "string" && typeof e.suivi === "string";
};

/**
 * Les rôles d'Echo à déclarer dans IAMDM (Administration › Applications), codes à reprendre tels quels. IAMDM ne transmet un
 * rôle « tout le réseau » qu'aux personnes du Siège : « utilisateur » est donc le rôle « par centre » (personnes des centres ;
 * Echo ne tient pas compte de la liste des centres) et « utilisateur_siege » le même profil pour le Siège.
 */
export const ROLES_IAMDM = { administrateur: "Administrateur", utilisateur_siege: "Utilisateur (Siège)", utilisateur: "Utilisateur" } as const;

/** Administrateur = tout (tous les clients) ; Utilisateur = consultation seule du client relié à IAMDM. Rôle inconnu = aucun droit. */
export type ProfilEcho = { role: "super" } | { role: "client"; droits: "lecture" };
export function profilDepuisRole(role: string): ProfilEcho | null {
  if (role === "administrateur") return { role: "super" };
  if (role === "utilisateur" || role === "utilisateur_siege") return { role: "client", droits: "lecture" };
  return null;
}

/** Où envoyer le navigateur pour entrer : la porte d'IAMDM, avec le retour déclaré, le défi PKCE et l'état. */
export function adresseEntree(p: { iamdm: string; application: string; appUrl: string; defi: string; etat: string }): string {
  const u = new URL(`${p.iamdm.replace(/\/+$/, "")}/entree/${p.application}`);
  u.search = new URLSearchParams({ retour: `${p.appUrl}/api/auth/retour`, defi: p.defi, methode: "S256", etat: p.etat }).toString();
  return u.toString();
}

/** Après « Se déconnecter » : IAMDM ferme ce suivi et sa propre session. */
export function adresseSortie(iamdm: string, application: string, suivi: string): string {
  const u = new URL(`${iamdm.replace(/\/+$/, "")}/entree/${application}/sortie`);
  u.searchParams.set("suivi", suivi);
  return u.toString();
}

export const aReverifier = (verifieLe: Date, maintenant: Date) => maintenant.getTime() - verifieLe.getTime() >= REVERIFICATION_MS;

/** Que faire de la session après une revérification. */
export function issueDeVerification(v: Verification, verifieLe: Date, maintenant: Date): "mettre_a_jour" | "garder" | "fermer" {
  if (v === "ok") return "mettre_a_jour";
  if (v === "refuse") return "fermer";
  return maintenant.getTime() - verifieLe.getTime() <= TOLERANCE_MS ? "garder" : "fermer";
}

/** Ne garder que les suites internes à Echo (pas de redirection ouverte). */
export function suiteSure(suite: string | null | undefined): string {
  if (!suite || !suite.startsWith("/") || suite.startsWith("//") || suite.includes("\\")) return "/admin";
  return suite;
}

/**
 * Une seule porte (10 décembre 2026) : quand Echo est branché sur IAMDM, une session ne vaut que si elle vient d'IAMDM,
 * ou si c'est le secours « super ». Les anciens comptes d'Echo restent en base, mais n'ouvrent plus rien.
 * Sans IAMDM (essai local, autre hébergement), rien ne change.
 */
export const sessionAdmise = (porteActive: boolean, s: { role: string; iamdm: boolean }): boolean =>
  !porteActive || s.iamdm || s.role === "super";
