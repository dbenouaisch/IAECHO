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
