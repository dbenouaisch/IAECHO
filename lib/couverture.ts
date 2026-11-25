import { sql } from "./db";
import type { Cfg } from "./config";
import { vue } from "./themes";
import { tableau, COLS } from "./entreprise";
import { domaine } from "./apprentissage";

/**
 * Couverture par émetteur : la liste « Organismes à surveiller » du dossier d'entreprise.
 * Un organisme est couvert s'il a un flux lu chaque matin, ou si un contenu de son site (ou qui le nomme) a été lu récemment,
 * ou s'il a fait l'objet d'une recherche ciblée. Les autres sont proposés à la vérification, les plus anciens d'abord.
 */
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const DELAI = { haute: 7, normale: 30 };

export type Emetteur = { nom: string; site: string; categorie: string; importance: "haute" | "normale"; flux: boolean; vu_le: string | null; verifie_le: string | null; jours: number | null; a_verifier: boolean };

export async function couverture(tenantId: number, cfg: Cfg): Promise<Emetteur[]> {
  const liste = tableau(cfg?.entreprise?.emetteurs, [...COLS.emetteurs]).filter((x) => x.nom);
  if (!liste.length) return [];
  const flux = new Set(vue(cfg).sources.filter((s) => s.actif).map((s) => domaine(s.url)));
  const [vus, verifs, apprises] = await Promise.all([
    sql()`SELECT url, titre, max(date) AS d FROM collecte WHERE tenant_id = ${tenantId} AND date > now() - interval '45 days' GROUP BY url, titre`,
    sql()`SELECT nom, verifie_le FROM emetteurs_etat WHERE tenant_id = ${tenantId}`,
    sql()`SELECT domaine FROM sources_apprises WHERE tenant_id = ${tenantId} AND statut = 'active'`,
  ]) as [{ url: string | null; titre: string; d: string }[], { nom: string; verifie_le: string }[], { domaine: string }[]];
  for (const a of apprises) flux.add(a.domaine);
  const verif = new Map(verifs.map((v) => [norm(v.nom), v.verifie_le]));
  const parDomaine = new Map<string, string>();
  for (const v of vus) { const d = domaine(v.url); if (d && (!parDomaine.has(d) || parDomaine.get(d)! < v.d)) parDomaine.set(d, v.d); }
  return liste.map((x) => {
    const importance = /haute/i.test(x.importance) ? "haute" as const : "normale" as const;
    const site = x.site.replace(/^www\./, "").toLowerCase();
    const aFlux = !!site && [...flux].some((d) => d === site || d.endsWith("." + site) || site.endsWith("." + d));
    let vu: string | null = null;
    if (site) for (const [d, date] of parDomaine) if ((d === site || d.endsWith("." + site)) && (!vu || vu < date)) vu = date;
    const verifie = verif.get(norm(x.nom)) ?? null;
    const dernier = [vu, verifie].filter(Boolean).map((d) => new Date(d!).getTime()).sort((a, b) => b - a)[0] ?? null;
    const jours = dernier === null ? null : Math.floor((Date.now() - dernier) / 864e5);
    return { nom: x.nom, site, categorie: x.categorie, importance, flux: aFlux, vu_le: vu, verifie_le: verifie, jours, a_verifier: !aFlux && (jours === null || jours >= DELAI[importance]) };
  });
}

/** Les organismes à vérifier aujourd'hui : importance haute d'abord, puis les plus anciens. */
export function aVerifier(c: Emetteur[], max: number): Emetteur[] {
  return c.filter((x) => x.a_verifier).sort((a, b) => (a.importance === b.importance ? (b.jours ?? 9999) - (a.jours ?? 9999) : a.importance === "haute" ? -1 : 1)).slice(0, max);
}

export async function marquerVerifies(tenantId: number, noms: string[]) {
  for (const n of noms.map((x) => x.trim()).filter(Boolean).slice(0, 30))
    await sql()`INSERT INTO emetteurs_etat (tenant_id, nom, verifie_le) VALUES (${tenantId}, ${n.slice(0, 120)}, now()) ON CONFLICT (tenant_id, nom) DO UPDATE SET verifie_le = now()`;
}

/**
 * Vocabulaire appris par thème : termes fréquents dans les articles envoyés d'un thème (sigles, mots propres au sujet)
 * et absents de ses mots-clés. Sert à varier les requêtes sans intervention.
 */
const VIDES = new Set("avec dans pour sans plus moins leur leurs cette sont etre avoir fait faire comme mais aussi entre apres avant depuis selon chez sous vers dont tout tous toute toutes autre autres nouveau nouvelle nouveaux nouvelles premier premiere france francais francaise annee annees article contre encore quand notre votre janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre audition auditif auditive auditives auditifs".split(" "));
export async function vocabulaire(tenantId: number, cfg: Cfg): Promise<{ theme: string; termes: string[] }[]> {
  const v = vue(cfg);
  const rows = (await sql()`SELECT theme, titre, resume FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '90 days'`) as { theme: string | null; titre: string; resume: string | null }[];
  const nomDe = new Map<string, string>();
  for (const t of v.themes) { nomDe.set(norm(t.nom), t.nom); for (const a of t.anciens_noms) nomDe.set(norm(a), t.nom); for (const r of t.recherches) if (!nomDe.has(norm(r.nom))) nomDe.set(norm(r.nom), t.nom); }
  const entites = new Set(tableau(cfg?.entreprise?.concurrents, ["nom"]).concat(tableau(cfg?.entreprise?.fournisseurs, ["nom"]), tableau(cfg?.entreprise?.partenaires, ["nom"])).flatMap((x) => norm(x.nom).split(" ")));
  const total = new Map<string, number>();
  const parTheme = new Map<string, Map<string, { n: number; forme: string }>>();
  const dedup = new Set<string>();
  for (const r of rows) {
    const theme = nomDe.get(norm(r.theme ?? "")); if (!theme || dedup.has(theme + r.titre)) continue; dedup.add(theme + r.titre);
    const brut = `${r.titre} ${r.resume ?? ""}`;
    const termes = new Map<string, string>();
    for (const m of brut.matchAll(/\b[A-ZÀ-Ý]{2,7}\b/g)) termes.set(norm(m[0]), m[0]);
    for (const w of brut.split(/[^\p{L}\d%]+/u)) { const k = norm(w); if (k.length >= 7 && !VIDES.has(k) && !termes.has(k)) termes.set(k, w.toLowerCase()); }
    const m = parTheme.get(theme) ?? new Map(); parTheme.set(theme, m);
    for (const [k, forme] of termes) { const e = m.get(k) ?? { n: 0, forme }; e.n++; m.set(k, e); total.set(k, (total.get(k) ?? 0) + 1); }
  }
  return v.themes.filter((t) => t.actif).map((t) => {
    const connus = new Set(t.recherches.flatMap((r) => [...r.mots_cles, ...r.precision]).flatMap((x) => norm(x).split(" ")));
    const m = parTheme.get(t.nom) ?? new Map<string, { n: number; forme: string }>();
    const termes = [...m.entries()].filter(([k, e]) => e.n >= 3 && e.n >= (total.get(k) ?? 0) * 0.6 && !connus.has(k) && !entites.has(k))
      .sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([, e]) => e.forme);
    return { theme: t.nom, termes };
  }).filter((x) => x.termes.length);
}
