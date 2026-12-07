/**
 * Planning d'envoi par destinataire. Fonctions pures (aucun accès à la base) : testées dans tests/planning.test.mjs.
 *
 * Chaque destinataire peut porter `planning: { mode: "general" | "perso", jours: [...] }`.
 * Absent, `general` ou sans jour : le planning général (`planning.jours`) s'applique.
 * L'heure reste celle de la tâche planifiée : une seule édition par jour, pour les lecteurs prévus ce jour-là.
 * Générique : aucun nom de client ici.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Cfg = Record<string, any>;

export const JOURS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as const;
const NOMS: Record<string, string> = { lun: "lundi", mar: "mardi", mer: "mercredi", jeu: "jeudi", ven: "vendredi", sam: "samedi", dim: "dimanche" };
const JOURS_GENERAUX = ["lun", "mar", "mer", "jeu", "ven"];

const propres = (j: unknown): string[] => {
  const l = (Array.isArray(j) ? j : []).map((x) => String(x).slice(0, 3).toLowerCase());
  return JOURS.filter((x) => l.includes(x));
};

/** Date du jour à Paris, AAAA-MM-JJ. */
export function aujourdhuiParis(now: Date = new Date()): string {
  return now.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
}

const midi = (iso: string) => new Date(`${iso}T12:00:00Z`);
/** Décale une date AAAA-MM-JJ de n jours. */
export function decaler(iso: string, n: number): string {
  return new Date(midi(iso).getTime() + n * 864e5).toISOString().slice(0, 10);
}
/** Jour de la semaine (lun… dim) d'une date AAAA-MM-JJ. */
export function jourDe(iso: string): string {
  return JOURS[(midi(iso).getUTCDay() + 6) % 7];
}
/** « vendredi 4 décembre ». */
export function dateLisible(iso: string): string {
  return midi(iso).toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).replace(/ 1 /, " 1er ");
}

/** Jours du planning général. */
export function joursGeneraux(cfg: Cfg): string[] {
  const j = propres(cfg?.planning?.jours);
  return j.length || Array.isArray(cfg?.planning?.jours) ? j : JOURS_GENERAUX;
}

/** Le destinataire a-t-il un rythme à lui ? */
export function estPerso(d: Cfg): boolean {
  return d?.planning?.mode === "perso" && propres(d.planning.jours).length > 0;
}

/** Jours de réception d'un destinataire. */
export function joursLecteur(cfg: Cfg, d: Cfg): string[] {
  return estPerso(d) ? propres(d.planning.jours) : joursGeneraux(cfg);
}

const actifs = (cfg: Cfg): Cfg[] => ((cfg?.destinataires ?? []) as Cfg[]).filter((d) => d && d.actif !== false && String(d.email ?? "").trim());

/** Jours où au moins un lecteur actif attend une édition : ce sont les jours où la tâche planifiée doit tourner. */
export function unionJours(cfg: Cfg): string[] {
  const s = new Set<string>(actifs(cfg).flatMap((d) => joursLecteur(cfg, d)));
  return JOURS.filter((j) => s.has(j));
}

/** Jours choisis par un lecteur mais absents du planning général (la tâche planifiée doit les couvrir aussi). */
export function joursHorsGeneral(cfg: Cfg): string[] {
  const g = joursGeneraux(cfg);
  return unionJours(cfg).filter((j) => !g.includes(j));
}

/** Lecteurs actifs servis et non servis à cette date. Agent en pause : personne. */
export function lecteursDuJour(cfg: Cfg, iso: string): { servis: Cfg[]; nonServis: Cfg[] } {
  const j = jourDe(iso);
  const pause = cfg?.planning?.actif === false;
  const servis: Cfg[] = [], nonServis: Cfg[] = [];
  for (const d of actifs(cfg)) (!pause && joursLecteur(cfg, d).includes(j) ? servis : nonServis).push(d);
  return { servis, nonServis };
}

/**
 * Dates (croissantes) strictement comprises entre le précédent jour de réception du lecteur et `iso` :
 * les jours dont il n'a pas reçu l'édition, à rattraper. Vide pour un lecteur servi la veille.
 */
export function joursManques(cfg: Cfg, d: Cfg, iso: string, max = 14): string[] {
  const jours = joursLecteur(cfg, d);
  const out: string[] = [];
  for (let i = 1; i <= max; i++) {
    const x = decaler(iso, -i);
    if (jours.includes(jourDe(x))) break;
    out.unshift(x);
  }
  return out;
}

/** Précédent jour de réception prévu avant `iso` (null au-delà de `max` jours). */
export function precedentEnvoi(cfg: Cfg, d: Cfg, iso: string, max = 14): string | null {
  const jours = joursLecteur(cfg, d);
  for (let i = 1; i <= max; i++) { const x = decaler(iso, -i); if (jours.includes(jourDe(x))) return x; }
  return null;
}

/**
 * Le lecteur reçoit-il « La semaine en bref » à cette date ?
 * Le jour de récap général s'il est servi ce jour-là ; sinon son dernier jour de réception de la semaine.
 */
export function recapAujourdhui(cfg: Cfg, d: Cfg, iso: string): boolean {
  const recap = String(cfg?.planning?.jour_recap ?? "ven").slice(0, 3).toLowerCase();
  if (recap === "non") return false;
  const jours = joursLecteur(cfg, d), j = jourDe(iso);
  if (!jours.includes(j)) return false;
  return jours.includes(recap) ? j === recap : j === jours[jours.length - 1];
}

/** Prochaine date de réception à partir de `iso` (ce jour compris si `inclure`). */
export function prochainJour(cfg: Cfg, d: Cfg, iso: string, inclure = false): string | null {
  if (cfg?.planning?.actif === false || d?.actif === false) return null;
  const jours = joursLecteur(cfg, d);
  for (let i = inclure ? 0 : 1; i <= 8; i++) { const x = decaler(iso, i); if (jours.includes(jourDe(x))) return x; }
  return null;
}

/** Libellé court du rythme : « Comme l'agent », « Tous les jours ouvrés », « Hebdo, vendredi », « lun, mer, ven ». */
export function libelleRythme(cfg: Cfg, d: Cfg): string {
  if (!estPerso(d)) return "Comme l'agent";
  const j = joursLecteur(cfg, d);
  if (j.length === 1) return `Hebdo, ${NOMS[j[0]]}`;
  if (j.length === 7) return "Tous les jours";
  if (j.join() === JOURS_GENERAUX.join()) return "Tous les jours ouvrés";
  return j.join(", ");
}

/** Lecteurs de même rôle, mêmes thèmes et même période : un seul essentiel à rédiger pour le groupe. */
export function groupeEssentiel(d: Cfg, depuis: string | null): string {
  const themes = Array.isArray(d?.themes) ? [...d.themes].map(String).sort().join("+") : "tous";
  return [String(d?.role ?? "").trim().toLowerCase() || "sans-role", themes, depuis ?? "jour"].join("|");
}

/** Remet au propre le planning saisi pour un destinataire (null = planning général). */
export function planningPropre(mode: unknown, jours: unknown): { mode: "perso"; jours: string[] } | null {
  const j = propres(jours);
  return mode === "perso" && j.length ? { mode: "perso", jours: j } : null;
}

/** Ligne de l'archive des envois, réduite à ce qui sert au choix du rattrapage. */
export type LigneArchive = { id: number; jour: string; theme: string | null; titre: string; url: string | null; score: number | null; impact_niveau: string | null; destinataires: string[] | null };

/** Clé d'un article archivé : son adresse sans paramètres de suivi, sinon son titre. */
export const cleArchive = (r: { url: string | null; titre: string }): string =>
  r.url ? String(r.url).split("#")[0].replace(/[?&]utm_[^&]+/g, "").replace(/\/$/, "").toLowerCase() : "t:" + String(r.titre).trim().toLowerCase();

const RANG: Record<string, number> = { fort: 0, moyen: 1, faible: 2 };

/**
 * Articles à rattraper pour un lecteur : archivés un jour où il n'était pas servi, dans ses thèmes, jamais reçus de lui
 * (quelle que soit la ligne d'archive), les plus importants d'abord, dans la limite du plafond. Renvoie les identifiants d'archive.
 */
export function choisirRattrapage(lignes: LigneArchive[], o: { email: string; manques: string[]; themes: Set<string> | null; format?: string; max: number }): number[] {
  const email = o.email.trim().toLowerCase(), manques = new Set(o.manques);
  const groupes = new Map<string, { recu: boolean; choix: LigneArchive | null }>();
  for (const r of lignes) {
    const k = cleArchive(r);
    const g = groupes.get(k) ?? { recu: false, choix: null };
    if ((r.destinataires ?? []).some((d) => String(d).toLowerCase() === email)) g.recu = true;
    if (manques.has(r.jour) && (!g.choix || r.jour > g.choix.jour || (r.jour === g.choix.jour && r.id > g.choix.id))) g.choix = r;
    groupes.set(k, g);
  }
  return [...groupes.values()]
    .filter((g) => !g.recu && g.choix)
    .map((g) => g.choix as LigneArchive)
    .filter((r) => (!o.themes || o.themes.has(String(r.theme))) && (o.format !== "essentiel" || r.impact_niveau === "fort"))
    .sort((a, b) => (RANG[String(a.impact_niveau)] ?? 1) - (RANG[String(b.impact_niveau)] ?? 1) || (b.score ?? 0) - (a.score ?? 0) || (a.jour < b.jour ? 1 : a.jour > b.jour ? -1 : b.id - a.id))
    .slice(0, Math.max(0, o.max))
    .map((r) => r.id);
}
