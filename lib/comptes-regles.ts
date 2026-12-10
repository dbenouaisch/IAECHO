/**
 * Règles pures des comptes de la console (sans base) : identifiants, droits, libellés.
 * Un client peut avoir, en plus de son accès principal, plusieurs comptes nommés, chacun « modifier » ou « lecture ».
 */

export type Droits = "modifier" | "lecture";

/** Longueur minimale d'un mot de passe de la console d'un client (accès principal et comptes nommés). Le mot de passe
 * du super-administrateur (ECHO_ADMIN_PASSWORD) garde 12 caractères au moins. */
export const MDP_MIN = 10;

export const LIBELLE_DROITS: Record<Droits, string> = {
  modifier: "Peut modifier",
  lecture: "Consultation seule",
};

/** Identifiant : 3 à 81 caractères, minuscules, chiffres, point, tiret, @, + ou _ (une adresse e-mail convient). */
export function identifiantValide(v: string): boolean {
  return /^[a-z0-9][a-z0-9._@+-]{2,80}$/.test(v);
}

/** Identifiant normalisé pour la comparaison (la connexion ne tient pas compte des majuscules ni des espaces autour). */
export const normaliser = (v: string) => v.trim().toLowerCase();

export function droitsValides(v: string): Droits {
  return v === "modifier" ? "modifier" : "lecture";
}

/** Une session peut-elle enregistrer des changements ? Super-administrateur et accès principal du client : oui. */
export function peutModifier(s: { role: "super" } | { role: "client"; droits?: Droits }): boolean {
  return s.role === "super" || s.droits !== "lecture";
}

/* ——— Limitation des essais de connexion ——— */

/** Échecs tolérés par fenêtre, par adresse IP et par identifiant. */
export const ESSAIS_MAX = 8;
export const FENETRE_ESSAIS_MINUTES = 15;

/**
 * Adresse IP du visiteur. Vercel remplace x-forwarded-for par l'IP réelle ; Caddy (VPS) ajoute l'IP réelle en dernier.
 * On garde donc la dernière valeur : celles placées avant peuvent être inventées par le visiteur.
 */
export function ipDuClient(xForwardedFor: string | null, xRealIp: string | null): string {
  const derniere = (xForwardedFor ?? "").split(",").map((x) => x.trim()).filter(Boolean).pop();
  return (derniere || (xRealIp ?? "").trim() || "inconnue").slice(0, 64);
}

/** Clés comptées pour un essai : l'IP toujours, l'identifiant s'il est saisi. */
export function clesEssai(ip: string, identifiant: string): string[] {
  const id = normaliser(identifiant);
  return id ? [`ip:${ip}`, `id:${id}`] : [`ip:${ip}`];
}

/** Trop d'échecs récents sur l'une des clés. */
export const bloque = (echecs: number[]) => echecs.some((n) => n >= ESSAIS_MAX);
