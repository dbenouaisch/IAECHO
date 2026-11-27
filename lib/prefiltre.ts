import { sql } from "./db";
import { listes } from "./references";
import { vue } from "./themes";
import { motsAuto } from "./references";

/**
 * Tri côté serveur, avant que Claude ne lise les flux : ce qui ne demande aucun jugement est fait ici.
 * - mot exclu de la source ;
 * - déjà envoyé (même URL ou même titre) à tous les lecteurs visés ;
 * - source au filtre « pertinent » : aucun mot-clé d'une recherche active ni aucune entité du dossier d'entreprise.
 * Les articles écartés restent mémorisés (tendances) et leurs titres sont rendus à Claude en liste courte.
 * Générique : aucun nom de client ici. Désactivable par collecte.prefiltre_serveur = false.
 */

type Cfg = Record<string, any>;
const norm = (s: string) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Mots trop généraux pour signaler à eux seuls qu'un article est dans le sujet. */
const GENERIQUES = new Set(("actualite actualites nouveau nouvelle nouvelles annonce annonces communique publication publie france francais francaise europe europeen "
  + "marche secteur entreprise entreprises groupe groupes reseau reseaux centre centres offre offres prix etude etudes "
  + "janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre semaine annee mois "
  + "avec dans pour sans plus moins tres leur leurs cette sont etre avoir fait faire comme mais aussi entre apres avant depuis selon chez sous vers dont tout tous").split(" "));

/** Racine courte d'un mot, pour que « remboursement » reconnaisse « remboursements » et « rembourser ». */
const racine = (w: string) => (w.length > 7 ? w.slice(0, 7) : w);

export type Vocabulaire = { racines: Set<string>; expressions: string[] };

/** Vocabulaire du client : mots-clés et précisions des recherches actives, entités du dossier d'entreprise, nom de l'entreprise. */
export function vocabulaireClient(cfg: Cfg): Vocabulaire {
  const termes: string[] = [];
  for (const t of vue(cfg).themes.filter((x) => x.actif)) {
    termes.push(t.nom);
    for (const r of t.recherches.filter((x) => x.actif)) termes.push(r.nom, ...r.mots_cles, ...r.precision, ...motsAuto(r, cfg));
  }
  const l = listes(cfg);
  const entites = [...l.concurrents.flatMap((x) => [x.nom, x.recherche]), ...l.fournisseurs, ...l.partenaires.map((x) => x.nom), String(cfg?.entreprise?.nom ?? "")]
    .flatMap((x) => String(x).split(/,|;|\bOR\b/i)).map((x) => norm(x.replace(/["()]/g, " "))).filter((x) => x.length >= 3);
  const racines = new Set<string>();
  for (const t of termes) for (const w of norm(t).split(" ")) if (w.length >= 5 && !GENERIQUES.has(w) && !/^\d+$/.test(w)) racines.add(racine(w));
  // Les noms propres courts (marques, sigles) se cherchent tels quels, en mot entier.
  return { racines, expressions: [...new Set(entites)] };
}

export function correspond(texte: string, v: Vocabulaire): boolean {
  const n = ` ${norm(texte)} `;
  if (v.expressions.some((e) => n.includes(` ${e} `))) return true;
  return n.split(" ").some((w) => w.length >= 5 && v.racines.has(racine(w)));
}

export type ArticleLu = { titre: string; url: string; date: string | null; extrait: string; jamais_vu?: boolean };
export type Ecarte = { titre: string; source: string; raison: "mot_exclu" | "deja_envoye" | "hors_mots_cles" };

/** Clés (URL sans paramètres de suivi, titre normalisé) des articles déjà reçus par TOUS les lecteurs visés. */
export async function dejaEnvoyes(tenantId: number, lecteurs: string[], jours: number): Promise<Set<string>> {
  if (!lecteurs.length) return new Set();
  const rows = (await sql()`SELECT url, titre, destinataires FROM historique
    WHERE tenant_id = ${tenantId} AND date_envoi > now() - make_interval(days => ${jours})`) as { url: string | null; titre: string; destinataires: string[] }[];
  const cles = new Set<string>();
  const vises = lecteurs.map((x) => x.toLowerCase());
  for (const r of rows) {
    const recus = new Set((r.destinataires ?? []).map((x) => x.toLowerCase()));
    if (!vises.every((e) => recus.has(e))) continue;
    if (r.url) cles.add(cleUrl(r.url));
    cles.add("t:" + norm(r.titre));
  }
  return cles;
}
export const cleUrl = (u: string) => String(u).split("#")[0].replace(/[?&]utm_[^&]+/g, "").replace(/\/$/, "").toLowerCase();

export function prefiltrer(
  articles: ArticleLu[],
  source: { nom: string; filtre: string; exclure: string[] },
  voc: Vocabulaire,
  envoyes: Set<string>,
): { garde: ArticleLu[]; ecartes: Ecarte[] } {
  const garde: ArticleLu[] = [];
  const ecartes: Ecarte[] = [];
  const exclus = source.exclure.map(norm).filter(Boolean);
  for (const a of articles) {
    const texte = `${a.titre} ${a.extrait}`;
    const n = ` ${norm(texte)} `;
    if (exclus.some((m) => n.includes(` ${m} `) || (m.length >= 6 && n.includes(m)))) { ecartes.push({ titre: a.titre, source: source.nom, raison: "mot_exclu" }); continue; }
    if (envoyes.has(cleUrl(a.url)) || envoyes.has("t:" + norm(a.titre))) { ecartes.push({ titre: a.titre, source: source.nom, raison: "deja_envoye" }); continue; }
    if (source.filtre === "pertinent" && !correspond(texte, voc)) { ecartes.push({ titre: a.titre, source: source.nom, raison: "hors_mots_cles" }); continue; }
    garde.push(a);
  }
  return { garde, ecartes };
}
