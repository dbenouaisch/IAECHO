import { sql } from "./db";
import type { Cfg } from "./config";
import { tableau, COLS } from "./entreprise";
import { lireJson, lireLiens } from "./flux";
import { memoriser } from "./emergence";

/**
 * Sources primaires lues par le serveur, sans IA et sans recherche web :
 * 1. Registre des entreprises (API publique recherche-entreprises.api.gouv.fr, base SIRENE de l'Insee, sans clé) :
 *    établissements créés ou fermés récemment sous le nom d'un concurrent du dossier d'entreprise, rapprochés des implantations du client.
 *    Une ouverture apparaît au registre avant d'apparaître dans la presse.
 * 2. Pages surveillées (dossier d'entreprise › « Pages surveillées ») : page d'offres ou d'actualités d'un concurrent, dossier législatif
 *    d'une assemblée… Le serveur compare les liens de la page à ceux du passage précédent et rend les nouveaux.
 * Chaque nouveauté n'est rendue qu'une fois.
 */

const API = "https://recherche-entreprises.api.gouv.fr/search";
const NAF_DEFAUT = ["47.74Z", "47.78A"]; // commerce de détail d'articles médicaux / d'optique : réglable par collecte.sirene_naf ([] = pas de filtre)
const VIDES = new Set(["de", "du", "des", "la", "le", "les", "et", "l", "d", "en", "sa", "sas", "sarl"]);
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const dep = (cp: string) => (/^97\d/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2));
const JOUR = 864e5;
// L'API publique limite le débit (7 appels par seconde environ) : appels un par un, espacés, et nouvel essai après un refus « trop d'appels » (HTTP 429).
const ESPACEMENT_MS = 250;
const ATTENTES_429_MS = [1500, 4000];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function etat(tenantId: number, cle: string): Promise<string[] | null> {
  const r = (await sql()`SELECT valeurs FROM primaires_etat WHERE tenant_id = ${tenantId} AND cle = ${cle}`) as { valeurs: string[] }[];
  return r.length ? r[0].valeurs : null;
}
async function garder(tenantId: number, cle: string, valeurs: string[]) {
  const v = valeurs.slice(-3000);
  await sql()`INSERT INTO primaires_etat (tenant_id, cle, valeurs, maj) VALUES (${tenantId}, ${cle.slice(0, 500)}, ${v}::text[], now())
    ON CONFLICT (tenant_id, cle) DO UPDATE SET valeurs = EXCLUDED.valeurs, maj = now()`;
}

/** Exécute les tâches par paquets de `n`, avec un délai global : au-delà, les tâches restantes ne sont pas lancées. */
async function parPaquets<T, R>(items: T[], n: number, fin: number, f: (x: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length && Date.now() < fin) { const k = i++; out[k] = await f(items[k]).catch(() => null); }
  }));
  return out;
}

type Etab = Record<string, any>;
export type Mouvement = {
  type: "ouverture" | "fermeture"; concurrent: string; enseigne: string; siret: string; adresse: string; code_postal: string; commune: string;
  date: string; activite: string; proximite: string | null; source: string;
};

function proximiteDe(cp: string, implantations: { nom: string; cp: string }[]): string | null {
  if (!cp) return null;
  const meme = implantations.filter((x) => x.cp === cp);
  if (meme.length) return `même code postal que ${meme.map((x) => x.nom).slice(0, 3).join(", ")} (${cp})`;
  const d = dep(cp);
  const memeDep = implantations.filter((x) => x.cp && dep(x.cp) === d);
  if (memeDep.length) return `département ${d} : ${memeDep.length} implantation${memeDep.length > 1 ? "s" : ""} (${memeDep.map((x) => x.nom).slice(0, 3).join(", ")}${memeDep.length > 3 ? "…" : ""})`;
  return null;
}

export async function registreConcurrents(tenantId: number, cfg: Cfg, fin: number) {
  if (cfg?.collecte?.sirene === false) return { statut: "desactive", interroges: 0, mouvements: [] as Mouvement[], erreurs: [] as string[] };
  // Les concurrents restés sans réponse au passage précédent passent en premier.
  const echecsAvant = new Set((await etat(tenantId, "sirene_echecs")) ?? []);
  const concurrents = tableau(cfg?.entreprise?.concurrents, [...COLS.concurrents]).filter((x) => x.nom).slice(0, 30)
    .sort((a, b) => Number(echecsAvant.has(b.nom)) - Number(echecsAvant.has(a.nom)));
  if (!concurrents.length) return { statut: "aucun_concurrent", interroges: 0, mouvements: [], erreurs: [] };
  const implantations = tableau(cfg?.entreprise?.implantations, [...COLS.implantations]).map((x) => ({ nom: x.nom, cp: x.cp.trim() }));
  const naf: string[] = Array.isArray(cfg?.collecte?.sirene_naf) ? cfg.collecte.sirene_naf.map(String) : NAF_DEFAUT;
  const jours = Math.min(365, Math.max(15, Number(cfg?.collecte?.sirene_jours) || 120));
  const depuis = Date.now() - jours * JOUR;
  const signales = new Set((await etat(tenantId, "sirene")) ?? []);
  const erreurs: string[] = [];
  const dedup = new Set<string>();

  const robots = new Map<string, string[] | null>();
  const res = await parPaquets(concurrents, 1, fin, async (c) => {
    const jetons = norm(c.nom).split(" ").filter((t) => t && !VIDES.has(t));
    if (!jetons.length) return [];
    const adresse = `${API}?q=${encodeURIComponent(c.nom)}&per_page=25&page=1`;
    let r = await lireJson(adresse, robots);
    for (const attente of ATTENTES_429_MS) {
      if (r.statut === "ok" || r.erreur !== "HTTP 429" || Date.now() + attente > fin) break;
      await pause(attente);
      r = await lireJson(adresse, robots);
    }
    await pause(ESPACEMENT_MS);
    if (r.statut !== "ok") { erreurs.push(`${c.nom} : ${r.erreur ?? r.statut}`); return null; }
    const results: Etab[] = Array.isArray((r.data as any)?.results) ? (r.data as any).results : [];
    const out: Mouvement[] = [];
    for (const ul of results) {
      const etabs: Etab[] = [...(Array.isArray(ul.matching_etablissements) ? ul.matching_etablissements : []), ...(ul.siege ? [ul.siege] : [])];
      const vus = new Set<string>();
      for (const e of etabs) {
        const siret = String(e?.siret ?? ""); if (!siret || vus.has(siret)) continue; vus.add(siret);
        const enseignes: string[] = Array.isArray(e.liste_enseignes) ? e.liste_enseignes.map(String) : [];
        const nomEtab = [ul.nom_complet, ul.nom_raison_sociale, ul.sigle, e.nom_commercial, ...enseignes].filter(Boolean).join(" ");
        const foin = ` ${norm(nomEtab)} `;
        // Tous les mots du nom (un mot de marge à partir de trois : « Alain Afflelou Acousticien » ↔ enseigne « AFFLELOU ACOUSTICIEN »).
        const trouves = jetons.filter((t) => foin.includes(` ${t} `)).length;
        if (trouves < (jetons.length <= 2 ? jetons.length : jetons.length - 1)) continue;
        const activite = String(e.activite_principale ?? ul.activite_principale ?? "");
        if (naf.length && activite && !naf.includes(activite)) continue;
        const ferme = e.etat_administratif === "F";
        const dateTxt = String((ferme ? e.date_fermeture : (e.date_creation ?? e.date_debut_activite)) ?? "");
        const t = Date.parse(dateTxt);
        if (!dateTxt || Number.isNaN(t) || t < depuis || t > Date.now() + JOUR) continue;
        const cle = `${ferme ? "f" : "o"}:${siret}`;
        if (signales.has(cle) || dedup.has(cle)) continue;
        dedup.add(cle);
        const cp = String(e.code_postal ?? "");
        out.push({
          type: ferme ? "fermeture" : "ouverture", concurrent: c.nom, enseigne: (enseignes[0] || e.nom_commercial || ul.nom_complet || c.nom).toString().slice(0, 120), siret,
          adresse: String(e.adresse ?? "").slice(0, 200), code_postal: cp, commune: String(e.libelle_commune ?? e.commune ?? ""), date: dateTxt.slice(0, 10), activite,
          proximite: proximiteDe(cp, implantations), source: `https://annuaire-entreprises.data.gouv.fr/etablissement/${siret}`,
        });
      }
    }
    return out;
  });
  const interroges = res.filter((x) => x !== null).length;
  await garder(tenantId, "sirene_echecs", concurrents.filter((_, i) => res[i] === null).map((c) => c.nom));
  // Au plus 25 par appel, les plus proches des implantations d'abord ; les autres seront rendus au passage suivant.
  const mouvements = res.flatMap((x) => x ?? []).sort((a, b) => (a.proximite ? 0 : 1) - (b.proximite ? 0 : 1) || b.date.localeCompare(a.date)).slice(0, 25);
  for (const m of mouvements) signales.add(`${m.type === "fermeture" ? "f" : "o"}:${m.siret}`);
  await garder(tenantId, "sirene", [...signales]);
  if (mouvements.length) await memoriser(tenantId, "page", mouvements.map((m) => ({
    titre: `${m.type === "ouverture" ? "Nouvel établissement" : "Fermeture d'un établissement"} ${m.enseigne} à ${m.commune} (${m.code_postal})`,
    url: m.source, source: "Registre des entreprises (SIRENE)", date: m.date, extrait: `${m.concurrent} · ${m.adresse}${m.proximite ? ` · ${m.proximite}` : ""}`,
  })));
  return { statut: interroges ? "ok" : "illisible", interroges, non_interroges: concurrents.length - interroges, fenetre_jours: jours, mouvements, restants: Math.max(0, dedup.size - mouvements.length), erreurs };
}

export type PageSuivie = { nom: string; url: string; type: string; statut: "nouveautes" | "inchange" | "premiere_lecture" | "illisible"; raison: string; nouveaux?: { titre: string; url: string }[] };

export async function pagesSurveillees(tenantId: number, cfg: Cfg, fin: number): Promise<PageSuivie[]> {
  const pages = tableau(cfg?.entreprise?.pages, [...COLS.pages]).filter((x) => /^https?:\/\//i.test(x.url)).slice(0, 30);
  const res = await parPaquets(pages, 5, fin, async (p): Promise<PageSuivie> => {
    const base = { nom: p.nom || p.url, url: p.url, type: p.type };
    const r = await lireLiens(p.url);
    if (r.statut !== "ok") return { ...base, statut: "illisible", raison: `page ${r.statut}${r.erreur ? ` (${r.erreur})` : ""}` };
    const cle = `page:${p.url}`;
    const avant = await etat(tenantId, cle);
    const urls = r.liens.map((l) => l.url);
    await garder(tenantId, cle, [...new Set([...(avant ?? []), ...urls])]);
    if (!avant) return { ...base, statut: "premiere_lecture", raison: `${urls.length} lien(s) enregistré(s) ; les nouveautés seront signalées à partir du prochain passage` };
    const connus = new Set(avant);
    const nouveaux = r.liens.filter((l) => !connus.has(l.url)).slice(0, 8);
    if (!nouveaux.length) return { ...base, statut: "inchange", raison: urls.length ? "aucun nouveau lien" : "aucun lien d'article lisible sur la page" };
    await memoriser(tenantId, "page", nouveaux.map((l) => ({ titre: l.titre, url: l.url, source: base.nom })));
    return { ...base, statut: "nouveautes", raison: `${nouveaux.length} nouveau(x) lien(s)`, nouveaux };
  });
  return res.map((x, i) => x ?? { nom: pages[i].nom || pages[i].url, url: pages[i].url, type: pages[i].type, statut: "illisible", raison: "non lue : délai de l'appel dépassé" });
}

export async function surveillerPrimaires(tenantId: number, cfg: Cfg) {
  const fin = Date.now() + 40_000; // le connecteur a 60 s ; on garde de la marge
  const [registre, pages] = await Promise.all([registreConcurrents(tenantId, cfg, fin), pagesSurveillees(tenantId, cfg, fin)]);
  return { registre, pages };
}
