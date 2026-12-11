/** Outils de texte communs (comparaisons de titres, de noms, de mots-clés). */

/** Retire les accents : « Équipe » → « Equipe ». */
export const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Forme de comparaison : minuscules, sans accents, tout ce qui n'est ni lettre ni chiffre devient une espace. */
export const motsSimples = (s: unknown) => sansAccents(String(s ?? "").toLowerCase()).replace(/[^a-z0-9]+/g, " ").trim();
