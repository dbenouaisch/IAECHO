/**
 * Règles pures de la page d'accueil du portail (sans base) : niveau d'attention d'un dossier, rendez-vous à venir,
 * titre du jour, répartition des recommandations par équipe. Le vocabulaire est celui du portail : positif, tourné vers l'action.
 */

export type Signal = { titre: string; url: string | null; impact_type: string | null; impact_niveau: string | null; dossier_id: number | null };
export type Niveau = "haute" | "suivre" | "calme";

export const LIBELLE_NIVEAU: Record<Niveau, string> = { haute: "Priorité haute", suivre: "À suivre", calme: "Sous contrôle" };

/** Un même article peut être inscrit plusieurs fois (un envoi par lecteur ou par jour) : on ne le compte qu'une fois. */
export function sansRepetition<T extends { titre: string; url: string | null }>(articles: T[]): T[] {
  const vus = new Set<string>();
  return articles.filter((a) => {
    const k = (a.url || a.titre).trim().toLowerCase();
    if (vus.has(k)) return false;
    vus.add(k);
    return true;
  });
}

/** Niveau d'attention d'un dossier : le plus haut niveau de vigilance relevé dans ses articles de la période. */
export function niveauDossier(articles: Signal[]): { niveau: Niveau; cases: number; articles: number; forts: number; moyens: number } {
  const vig = articles.filter((a) => a.impact_type === "risque");
  const forts = vig.filter((a) => a.impact_niveau === "fort").length;
  const moyens = vig.filter((a) => a.impact_niveau === "moyen").length;
  const niveau: Niveau = forts ? "haute" : vig.length ? "suivre" : "calme";
  return { niveau, cases: forts ? 5 : moyens ? 3 : vig.length ? 1 : 0, articles: articles.length, forts, moyens };
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Phrase sous la jauge d'un dossier : ce qu'Echo a relevé, sans jugement. */
export function phraseDossier(n: ReturnType<typeof niveauDossier>, periode: number): string {
  if (!n.articles) return periode <= 7 ? "Aucun article cette semaine." : `Aucun article sur ${periode} jours.`;
  if (n.forts) return `${pluriel(n.articles, "article")}, dont ${n.forts} de niveau fort.`;
  if (n.moyens) return `${pluriel(n.articles, "article")}, dont ${n.moyens} de niveau moyen.`;
  return `${pluriel(n.articles, "article")}, rien de marquant.`;
}

export type RendezVous = { date: string; libelle: string; dossier: string; jours: number };

/** Rendez-vous à venir (aujourd'hui compris), du plus proche au plus lointain. */
export function rendezVous(echeances: { date: string; libelle: string; dossier: string }[], auj: string, max = 5): RendezVous[] {
  const t0 = new Date(auj + "T12:00:00Z").getTime();
  return echeances
    .filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date >= auj)
    .map((e) => ({ ...e, jours: Math.round((new Date(e.date + "T12:00:00Z").getTime() - t0) / 864e5) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.libelle.localeCompare(b.libelle))
    .slice(0, max);
}

/** « J-5 », ou « Jour J » le jour même. */
export const compte = (jours: number) => (jours <= 0 ? "Jour J" : `J-${jours}`);

/** « 15 déc. » */
export const dateCourte = (date: string) => new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });
/** « 15 décembre » */
export const dateLongue = (date: string) => new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long" });

/**
 * Titre du jour quand Echo n'en a pas écrit : construit sur les seuls faits connus (dossier en priorité haute, prochain rendez-vous).
 */
export function titreParDefaut(prioritaires: string[], prochain: RendezVous | null): string {
  const quand = prochain ? (prochain.jours === 0 ? "aujourd'hui" : prochain.jours === 1 ? "demain" : `le ${dateLongue(prochain.date)}`) : null;
  if (prioritaires.length && prochain) return `Une longueur d'avance : ${prioritaires[0]} en priorité haute, prochain rendez-vous ${quand}.`;
  if (prioritaires.length) return `Une longueur d'avance : ${prioritaires[0]} en priorité haute cette semaine.`;
  if (prochain) return `Tout est sous contrôle. Prochain rendez-vous ${quand} : ${prochain.libelle}.`;
  return "Tout est sous contrôle. Echo veille pour le réseau.";
}

/** Prénom à saluer, à partir du nom du compte (« Yaël Benouaisch » donne « Yaël »). */
export function prenom(nom: string | null | undefined): string | null {
  const p = (nom ?? "").trim().split(/\s+/)[0];
  return p && !p.includes("@") ? p : null;
}

/** Recommandations par équipe : « Réseau / Finance » compte pour les deux équipes. */
export function parEquipe(responsables: (string | null)[]): { equipe: string; n: number }[] {
  const n = new Map<string, number>();
  for (const r of responsables) for (const e of new Set((r ?? "").split("/").map((x) => x.trim()).filter(Boolean))) n.set(e, (n.get(e) ?? 0) + 1);
  return [...n.entries()].map(([equipe, k]) => ({ equipe, n: k })).sort((a, b) => b.n - a.n || a.equipe.localeCompare(b.equipe));
}

/** Part du bruit écarté : articles lus qui n'ont pas été retenus. */
export const bruit = (lus: number, retenus: number): number | null => (lus > 0 ? Math.round((100 * (lus - retenus)) / lus) : null);

export const LIBELLE_REJET: Record<string, string> = {
  hors_theme: "Hors thème", trop_ancien: "Trop anciens", note_insuffisante: "Note trop basse",
  doublon_historique: "Déjà envoyés", mot_exclu: "Mot exclu", doublon: "Doublons",
};
