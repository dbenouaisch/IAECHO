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

export type Vocabulaire = { motsCles: string[][]; expressions: string[] };

/** Un mot-clé en mots significatifs : racine pour les mots longs, mot entier pour les sigles et mots courts. */
const LIAISONS = new Set("les des aux pour avec sur dans par une sans chez entre".split(" "));
function mots(terme: string): string[] {
  const w = norm(terme.replace(/["()]/g, " ")).split(" ").filter((x) => x.length >= 3 && !LIAISONS.has(x) && !/^\d+$/.test(x));
  // Un mot-clé d'un seul mot trop général ne suffit pas ; dans une expression, tous les mots comptent (« réseau de soins »).
  if (w.length === 1 && GENERIQUES.has(w[0])) return [];
  return w.map((x) => (x.length >= 5 ? racine(x) : `=${x}`));
}

/**
 * Vocabulaire du client : mots-clés des recherches actives, précisions de plusieurs mots (« ticket modérateur ») — les précisions
 * d'un seul mot ne font que resserrer une requête —, entités du dossier d'entreprise et dossiers suivis ouverts. Un mot-clé de plusieurs mots ne compte que si tous ses mots sont présents.
 */
export function vocabulaireClient(cfg: Cfg, dossiers: string[] = []): Vocabulaire {
  const termes: string[] = [...dossiers];
  for (const t of vue(cfg).themes.filter((x) => x.actif))
    for (const r of t.recherches.filter((x) => x.actif)) termes.push(...r.mots_cles, ...motsAuto(r, cfg), ...r.precision.filter((p) => mots(p).length >= 2));
  const l = listes(cfg);
  const entites = [...l.concurrents.flatMap((x) => [x.nom, x.recherche]), ...l.fournisseurs, ...l.partenaires.map((x) => x.nom), String(cfg?.entreprise?.nom ?? "")]
    .flatMap((x) => String(x).split(/,|;|\bOR\b/i)).map((x) => norm(x.replace(/["()]/g, " "))).filter((x) => x.length >= 3);
  const motsCles = termes.map(mots).filter((m) => m.length);
  return { motsCles, expressions: [...new Set(entites)] };
}

export function correspond(texte: string, v: Vocabulaire): boolean {
  const n = ` ${norm(texte)} `;
  if (v.expressions.some((e) => n.includes(` ${e} `))) return true;
  const presents = new Set(n.trim().split(" ").flatMap((w) => [`=${w}`, ...(w.length >= 5 ? [racine(w)] : [])]));
  return v.motsCles.some((m) => m.every((x) => presents.has(x)));
}

export type ArticleLu = { titre: string; url: string; date: string | null; extrait: string; jamais_vu?: boolean };
export type Ecarte = { titre: string; source: string; raison: "mot_exclu" | "deja_envoye" | "hors_mots_cles" };

/** Clés (URL sans paramètres de suivi, titre normalisé) des articles déjà reçus par TOUS les lecteurs visés (ou, avec `dejaAnalyses`, déjà archivés un jour précédent). */
export async function dejaEnvoyes(tenantId: number, lecteurs: string[], jours: number, dejaAnalyses = false): Promise<Set<string>> {
  if (!lecteurs.length && !dejaAnalyses) return new Set();
  const rows = (await sql()`SELECT url, titre, destinataires, (date_envoi AT TIME ZONE 'Europe/Paris')::date < (now() AT TIME ZONE 'Europe/Paris')::date AS avant FROM historique
    WHERE tenant_id = ${tenantId} AND date_envoi > now() - make_interval(days => ${jours})`) as { url: string | null; titre: string; destinataires: string[]; avant: boolean }[];
  const cles = new Set<string>();
  const vises = lecteurs.map((x) => x.toLowerCase());
  for (const r of rows) {
    const recus = new Set((r.destinataires ?? []).map((x) => x.toLowerCase()));
    // Planning par destinataire (dejaAnalyses) : un article archivé un jour précédent a déjà été analysé ; les lecteurs
    // qui ne l'ont pas reçu l'auront par le rattrapage, pas par une seconde analyse.
    if (!(dejaAnalyses && r.avant) && !(vises.length && vises.every((e) => recus.has(e)))) continue;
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
