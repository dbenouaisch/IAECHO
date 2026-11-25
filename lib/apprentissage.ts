import { sql } from "./db";
import type { Cfg } from "./config";
import { vue } from "./themes";
import { listes } from "./references";
import { decouvrirFlux } from "./flux";

/** Apprentissage automatique des recherches web et des sources, à partir du journal, de la mémoire de collecte et des lectures. */

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const domaine = (u?: string | null) => { try { return new URL(String(u)).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const VIDES = new Set("avec dans pour sans plus moins tres leur leurs cette ces cet sont etre avoir fait faire comme mais aussi entre apres avant depuis selon chez sous vers dont tout tous toute toutes autre autres nouveau nouvelle nouveaux nouvelles deux trois premier premiere france francais francaise annee annees article articles actualite actualites selon contre entre encore quand quel quelle notre votre their with from that this have will about into more over after news".split(" "));

export type BilanRecherche = {
  id: string; theme: string; nom: string; priorite: string;
  editions: number; resultats: number; recents: number; retenus: number;
  requete_efficace: string | null; statut: "apprentissage" | "productive" | "peu_productive" | "a_reformuler";
  exclusions_probables: string[]; conseil: string;
};

export async function recherches(tenantId: number, cfg: Cfg): Promise<BilanRecherche[]> {
  const v = vue(cfg);
  const execs = (await sql()`SELECT created_at, details FROM executions
    WHERE tenant_id = ${tenantId} AND mode = 'reel' AND details ? 'recherches' ORDER BY created_at DESC LIMIT 20`) as { created_at: string; details: Cfg }[];
  const stats = new Map<string, { editions: number; resultats: number; recents: number; retenus: number; requetes: Map<string, number> }>();
  for (const e of execs) {
    const vus = new Set<string>();
    for (const r of (Array.isArray(e.details?.recherches) ? e.details.recherches : []) as Cfg[]) {
      const k = norm(String(r.recherche ?? r.theme ?? ""));
      if (!k) continue;
      const s = stats.get(k) ?? { editions: 0, resultats: 0, recents: 0, retenus: 0, requetes: new Map() };
      if (!vus.has(k)) { s.editions++; vus.add(k); }
      s.resultats += Number(r.resultats) || 0; s.recents += Number(r.recents) || 0; s.retenus += Number(r.retenus) || 0;
      if (r.requete) s.requetes.set(String(r.requete), (s.requetes.get(String(r.requete)) ?? 0) + (Number(r.retenus) || 0) * 10 + (Number(r.recents) || 0));
      stats.set(k, s);
    }
  }
  // Résultats de recherche mémorisés, envoyés ou non, pour repérer les mots qui n'amènent que du bruit.
  const collecte = (await sql()`SELECT c.recherche, c.titre, c.extrait,
      EXISTS (SELECT 1 FROM historique h WHERE h.tenant_id = c.tenant_id AND (h.url = c.url OR lower(h.titre) = lower(c.titre))) AS envoye
    FROM collecte c WHERE c.tenant_id = ${tenantId} AND c.origine = 'recherche' AND c.recherche IS NOT NULL AND c.date > now() - interval '60 days'`) as { recherche: string; titre: string; extrait: string | null; envoye: boolean }[];
  const l = listes(cfg);
  const proteges = new Set([...l.concurrents.map((x) => x.nom), ...l.fournisseurs, ...l.partenaires.map((x) => x.nom), String(cfg?.entreprise?.nom ?? "")].flatMap((x) => norm(x).split(" ")));

  return v.themes.filter((t) => t.actif).flatMap((t) => t.recherches.filter((r) => r.actif).map((r): BilanRecherche => {
    const s = stats.get(norm(r.nom)) ?? { editions: 0, resultats: 0, recents: 0, retenus: 0, requetes: new Map<string, number>() };
    const meilleure = [...s.requetes.entries()].sort((a, b) => b[1] - a[1])[0];
    const siens = new Set([...r.mots_cles, ...r.precision].flatMap((x) => norm(x).split(" ")));
    const res = collecte.filter((c) => norm(c.recherche) === norm(r.nom));
    const ecartes = res.filter((c) => !c.envoye), envoyes = res.filter((c) => c.envoye);
    let exclusions: string[] = [];
    if (ecartes.length >= 15) {
      const mots = (c: { titre: string; extrait: string | null }) => new Set(norm(`${c.titre} ${c.extrait ?? ""}`).split(" ").filter((w) => w.length >= 5 && !/^\d+$/.test(w) && !VIDES.has(w) && !siens.has(w) && !proteges.has(w)));
      const dansEnvoyes = new Set(envoyes.flatMap((c) => [...mots(c)]));
      const n = new Map<string, number>();
      for (const c of ecartes) for (const w of mots(c)) if (!dansEnvoyes.has(w)) n.set(w, (n.get(w) ?? 0) + 1);
      exclusions = [...n.entries()].filter(([, k]) => k >= 5 && k >= ecartes.length * 0.2).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => w);
    }
    const statut: BilanRecherche["statut"] = s.editions < 5 ? "apprentissage"
      : s.editions >= 8 && s.recents === 0 ? "a_reformuler"
      : s.editions >= 10 && s.retenus === 0 ? "peu_productive" : "productive";
    const conseil = {
      apprentissage: "Pas encore assez d'éditions pour juger.",
      productive: meilleure ? `Repartir de la requête qui a le mieux fonctionné, en faisant varier les mots-clés.` : "Continuer.",
      peu_productive: "Trouve des résultats récents mais rien n'est retenu : ne la lancer qu'un jour sur deux (jours pairs du mois) et resserrer la requête avec une précision.",
      a_reformuler: "Rien de récent depuis plusieurs éditions : changer de formulation (autres mots-clés de la liste, synonymes, terme anglais si le sujet est international) au lieu de répéter la même requête.",
    }[statut];
    return { id: r.id, theme: t.nom, nom: r.nom, priorite: r.priorite, editions: s.editions, resultats: s.resultats, recents: s.recents, retenus: s.retenus, requete_efficace: meilleure?.[0] ?? null, statut, exclusions_probables: exclusions, conseil };
  }));
}

/* ——— Sources ——— */

const PAUSE_APRES = 5; // échecs de lecture d'affilée avant la mise en pause d'un flux
const JAMAIS = /(^|\.)(google|youtube|facebook|linkedin|x|twitter|instagram|tiktok|wikipedia|reddit|amazon|msn|yahoo|bing|apple|t)\.(com|fr|org|co)$/;

/** Flux lus à chaque édition : ceux de la configuration et ceux qu'Echo a appris, sans les flux en pause. */
export async function fluxALire(tenantId: number, cfg: Cfg) {
  const conf = vue(cfg).sources.filter((x) => x.actif);
  const domConf = new Set(conf.map((x) => domaine(x.url)));
  const apprises = ((await sql()`SELECT domaine, url FROM sources_apprises WHERE tenant_id = ${tenantId} AND statut = 'active' AND url IS NOT NULL`) as { domaine: string; url: string }[])
    .filter((x) => !domConf.has(x.domaine))
    .map((x) => ({ url: x.url, nom: x.domaine, actif: true, filtre: "pertinent" as const, exclure: [] as string[], apprise: true, fenetre_jours: 0 }));
  const pauses = new Set(((await sql()`SELECT url FROM etat_flux WHERE tenant_id = ${tenantId} AND pause_jusqu > now()`) as { url: string }[]).map((x) => x.url));
  const tous = [...conf.map((x) => ({ ...x, apprise: false })), ...apprises];
  return { lire: tous.filter((x) => !pauses.has(x.url)), en_pause: tous.filter((x) => pauses.has(x.url)) };
}

export async function noterLecture(tenantId: number, res: { url: string; statut: string; erreur?: string }[]) {
  for (const r of res) {
    if (r.statut === "ok") await sql()`INSERT INTO etat_flux (tenant_id, url, echecs, dernier_ok, derniere_lecture, pause_jusqu) VALUES (${tenantId}, ${r.url}, 0, now(), now(), null)
      ON CONFLICT (tenant_id, url) DO UPDATE SET echecs = 0, dernier_ok = now(), derniere_lecture = now(), pause_jusqu = null, derniere_erreur = null`;
    else await sql()`INSERT INTO etat_flux (tenant_id, url, echecs, derniere_erreur, derniere_lecture) VALUES (${tenantId}, ${r.url}, 1, ${r.erreur ?? r.statut}, now())
      ON CONFLICT (tenant_id, url) DO UPDATE SET echecs = etat_flux.echecs + 1, derniere_erreur = EXCLUDED.derniere_erreur, derniere_lecture = now(),
        pause_jusqu = CASE WHEN etat_flux.echecs + 1 >= ${PAUSE_APRES} THEN now() + interval '7 days' ELSE etat_flux.pause_jusqu END`;
  }
}

export type QualiteSource = { domaine: string; collectes: number; envoyes: number; ouverts: number; note: number | null };
/** Qualité de chaque site sur 30 jours : part des articles lus qui ont été envoyés, et part des envoyés qui ont été ouverts. */
export async function qualites(tenantId: number): Promise<Map<string, QualiteSource>> {
  const [col, env, lus] = await Promise.all([
    sql()`SELECT url FROM collecte WHERE tenant_id = ${tenantId} AND date > now() - interval '30 days'`,
    sql()`SELECT url FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`,
    sql()`SELECT l.url, EXISTS (SELECT 1 FROM lectures x WHERE x.lien_id = l.id AND NOT x.suspect) AS lu FROM avis_liens l
      WHERE l.tenant_id = ${tenantId} AND l.mode = 'reel' AND l.origine = 'article' AND l.created_at > now() - interval '30 days'`,
  ]) as [{ url: string }[], { url: string }[], { url: string; lu: boolean }[]];
  const m = new Map<string, QualiteSource>();
  const get = (d: string) => { const q = m.get(d) ?? { domaine: d, collectes: 0, envoyes: 0, ouverts: 0, note: null }; m.set(d, q); return q; };
  for (const x of col) { const d = domaine(x.url); if (d) get(d).collectes++; }
  for (const x of env) { const d = domaine(x.url); if (d) get(d).envoyes++; }
  const liens = new Map<string, { n: number; lus: number }>();
  for (const x of lus) { const d = domaine(x.url); if (!d) continue; const c = liens.get(d) ?? { n: 0, lus: 0 }; c.n++; if (x.lu) c.lus++; liens.set(d, c); }
  for (const [d, c] of liens) get(d).ouverts = c.lus;
  for (const q of m.values()) {
    const l = liens.get(q.domaine);
    const retenu = q.collectes >= 5 ? q.envoyes / q.collectes : null;
    const lu = l && l.n >= 5 ? l.lus / l.n : null;
    q.note = retenu === null && lu === null ? null : Math.round(((retenu ?? lu!) * 0.5 + (lu ?? retenu!) * 0.5) * 100);
  }
  return m;
}

/**
 * Découverte de sources : un site qui fournit régulièrement des articles envoyés (au moins 3 en 30 jours) et qui n'est pas déjà lu
 * est testé ; s'il a un flux lisible (robots.txt respecté), il devient une source apprise, lue au filtre « pertinent ».
 * Une source apprise qui n'apporte plus rien pendant 60 jours est retirée.
 */
export async function decouvrir(tenantId: number, cfg: Cfg, budget = 2) {
  const deja = new Set([...vue(cfg).sources.map((x) => domaine(x.url)),
    ...((await sql()`SELECT domaine FROM sources_apprises WHERE tenant_id = ${tenantId} AND (statut <> 'sans_flux' OR verifie_le > now() - interval '30 days')`) as { domaine: string }[]).map((x) => x.domaine)]);
  const env = (await sql()`SELECT url FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days' AND url IS NOT NULL`) as { url: string }[];
  const n = new Map<string, number>();
  for (const x of env) { const d = domaine(x.url); if (d && !deja.has(d) && !JAMAIS.test(d)) n.set(d, (n.get(d) ?? 0) + 1); }
  const candidats = [...n.entries()].filter(([, k]) => k >= 3).sort((a, b) => b[1] - a[1]).slice(0, budget);
  const out: { domaine: string; url: string | null; raison: string }[] = [];
  for (const [d, k] of candidats) {
    const r = await decouvrirFlux(d).catch((e) => ({ url: null, raison: String((e as Error).message).slice(0, 120) }));
    await sql()`INSERT INTO sources_apprises (tenant_id, domaine, url, statut, articles, raison, verifie_le) VALUES (${tenantId}, ${d}, ${r.url}, ${r.url ? "active" : "sans_flux"}, ${k}, ${r.raison}, now())
      ON CONFLICT (tenant_id, domaine) DO UPDATE SET url = EXCLUDED.url, statut = EXCLUDED.statut, articles = EXCLUDED.articles, raison = EXCLUDED.raison, verifie_le = now()`;
    out.push({ domaine: d, ...r });
  }
  // Retrait des sources apprises devenues inutiles.
  await sql()`UPDATE sources_apprises s SET statut = 'retiree', raison = 'aucun article envoyé depuis 60 jours', verifie_le = now()
    WHERE s.tenant_id = ${tenantId} AND s.statut = 'active' AND s.decouverte_le < now() - interval '60 days'
      AND NOT EXISTS (SELECT 1 FROM historique h WHERE h.tenant_id = s.tenant_id AND h.date_envoi > now() - interval '60 days' AND h.url ILIKE '%' || s.domaine || '%')`;
  return out;
}

export async function sourcesApprises(tenantId: number) {
  return (await sql()`SELECT domaine, url, statut, articles, raison, decouverte_le, verifie_le FROM sources_apprises WHERE tenant_id = ${tenantId} ORDER BY statut, articles DESC`) as { domaine: string; url: string | null; statut: string; articles: number; raison: string | null; decouverte_le: string; verifie_le: string }[];
}

export async function etatsFlux(tenantId: number) {
  return (await sql()`SELECT url, echecs, derniere_erreur, dernier_ok, derniere_lecture, pause_jusqu FROM etat_flux WHERE tenant_id = ${tenantId}`) as { url: string; echecs: number; derniere_erreur: string | null; dernier_ok: string | null; derniere_lecture: string; pause_jusqu: string | null }[];
}
