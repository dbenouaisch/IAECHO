import { createHash } from "node:crypto";
import { sql } from "./db";
import type { Cfg } from "./config";
import { listes } from "./references";

/**
 * Mémoire de collecte et tendances émergentes.
 * Echo garde une trace de tout ce qu'il lit (flux, pages, résultats de recherche), même ce qui n'est pas envoyé.
 * Une entité du dossier d'entreprise (concurrent, fournisseur, partenaire) ou un sujet devient « émergent »
 * quand il est cité nettement plus que d'habitude, par plusieurs sources, sur une courte période.
 */
export const FENETRE = 14; // jours observés
export const REFERENCE = 56; // profondeur de la comparaison
export const APPRENTISSAGE = 28; // jours de mémoire avant la première détection
const CONSERVATION = 180;
const SILENCE = 21; // jours avant de reparler de la même tendance

export type Reglages = { actif: boolean; minimum: number; sources_min: number; facteur: number };
export function reglages(cfg: Cfg): Reglages {
  const t = cfg?.analyse?.tendances ?? {};
  const n = (v: unknown, d: number, min: number, max: number) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.min(max, Math.max(min, Number(v))) : d);
  return { actif: t.actif !== false, minimum: n(t.minimum, 3, 2, 10), sources_min: n(t.sources_min, 2, 1, 5), facteur: n(t.facteur, 2, 1.2, 5) };
}

export type Collecte = { titre: string; url?: string | null; source?: string | null; date?: string | null; extrait?: string | null; sujets?: string[]; recherche?: string | null };
type Ligne = { cle: string; titre: string; url: string | null; source: string | null; date: string; extrait: string | null; sujets: string[] };
export type Tendance = {
  type: "concurrent" | "fournisseur" | "partenaire" | "sujet"; nom: string;
  recents: number; habituel: number; sources: number; villes: { ville: string; sites: number }[];
  articles: { titre: string; url: string | null; source: string | null; date: string }[];
  analyse?: string | null;
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const hote = (u?: string | null) => { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch { return ""; } };
export const cleDe = (c: Collecte) => createHash("md5").update(c.url ? String(c.url).split("#")[0].replace(/[?&]utm_[^&]+/g, "") : norm(c.titre)).digest("hex");

/** Enregistre ce qui vient d'être lu. Sans effet sur l'édition : une erreur ici ne doit jamais la bloquer. */
export async function memoriser(tenantId: number, origine: "flux" | "page" | "recherche", items: Collecte[]): Promise<number> {
  let n = 0;
  try {
    const q = sql();
    for (const c of items) {
      const titre = String(c.titre ?? "").trim().slice(0, 400);
      if (titre.length < 8) continue;
      const d = c.date ? new Date(c.date) : new Date();
      const date = Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 864e5 ? new Date() : d;
      if (Date.now() - date.getTime() > CONSERVATION * 864e5) continue;
      const sujets = [...new Set((c.sujets ?? []).map((s) => String(s).trim().slice(0, 60)).filter(Boolean))].slice(0, 4);
      const r = (await q`INSERT INTO collecte (tenant_id, cle, date, titre, url, source, extrait, origine, sujets, recherche)
        VALUES (${tenantId}, ${cleDe(c)}, ${date.toISOString()}::timestamptz, ${titre}, ${c.url ?? null}, ${String(c.source ?? "").trim().slice(0, 120) || hote(c.url) || null},
                ${String(c.extrait ?? "").replace(/\s+/g, " ").trim().slice(0, 500) || null}, ${origine}, ${sujets}::text[], ${String(c.recherche ?? "").trim().slice(0, 120) || null})
        ON CONFLICT (tenant_id, cle) DO UPDATE SET sujets = CASE WHEN cardinality(EXCLUDED.sujets) > 0 THEN EXCLUDED.sujets ELSE collecte.sujets END,
          recherche = COALESCE(EXCLUDED.recherche, collecte.recherche)
        RETURNING (xmax = 0) AS neuf`) as { neuf: boolean }[];
      if (r[0]?.neuf) n++;
    }
    await q`DELETE FROM collecte WHERE tenant_id = ${tenantId} AND date < now() - make_interval(days => ${CONSERVATION})`;
  } catch (e) { console.error("memoriser", e); }
  return n;
}

export type Etat = { articles: number; sources: number; depuis: string | null; jours: number; pret: boolean; reste: number };
export async function etat(tenantId: number): Promise<Etat> {
  const r = (await sql()`SELECT count(*)::int AS n, count(DISTINCT source)::int AS s, min(created_at) AS d FROM collecte WHERE tenant_id = ${tenantId}`) as { n: number; s: number; d: string | null }[];
  const jours = r[0].d ? Math.floor((Date.now() - new Date(r[0].d).getTime()) / 864e5) : 0;
  return { articles: r[0].n, sources: r[0].s, depuis: r[0].d, jours, pret: jours >= APPRENTISSAGE, reste: Math.max(0, APPRENTISSAGE - jours) };
}

/** Entités suivies : noms du dossier d'entreprise et leurs variantes. */
function entites(cfg: Cfg): { type: Tendance["type"]; nom: string; formes: string[] }[] {
  const l = listes(cfg);
  const formes = (...x: string[]) => [...new Set(x.flatMap((s) => s.split(/,|;|\bOR\b|\bou\b/i)).map((s) => norm(s.replace(/["()]/g, " "))).filter((s) => s.length >= 4))];
  return [
    ...l.concurrents.map((c) => ({ type: "concurrent" as const, nom: c.nom, formes: formes(c.nom, c.recherche) })),
    ...l.fournisseurs.map((n) => ({ type: "fournisseur" as const, nom: n, formes: formes(n) })),
    ...l.partenaires.map((p) => ({ type: "partenaire" as const, nom: p.nom, formes: formes(p.nom) })),
  ].filter((e) => e.formes.length);
}

/** Mesure, pour chaque entité et chaque sujet, le rythme récent face au rythme habituel. */
export async function mesurer(tenantId: number, cfg: Cfg): Promise<{ etat: Etat; mesures: Tendance[] }> {
  const e = await etat(tenantId);
  const lignes = (await sql()`SELECT cle, titre, url, source, date, extrait, sujets FROM collecte
    WHERE tenant_id = ${tenantId} AND date > now() - make_interval(days => ${REFERENCE}) ORDER BY date DESC`) as Ligne[];
  const maintenant = Date.now();
  // Le rythme habituel ne se mesure que sur la période où la mémoire existait déjà.
  const debut = Math.max(maintenant - REFERENCE * 864e5, e.depuis ? new Date(e.depuis).getTime() : maintenant);
  const joursRef = Math.max(0, (maintenant - FENETRE * 864e5 - debut) / 864e5);
  const textes = lignes.map((l) => ({ l, t: ` ${norm(`${l.titre} ${l.extrait ?? ""}`)} `, recent: maintenant - new Date(l.date).getTime() <= FENETRE * 864e5 }));
  const villes = new Map<string, { ville: string; sites: number }>();
  for (const x of (cfg?.entreprise?.implantations ?? []) as Cfg[]) {
    const v = String(x.ville ?? "").trim(); const k = norm(v);
    if (k.length >= 4) villes.set(k, { ville: v, sites: (villes.get(k)?.sites ?? 0) + 1 });
  }
  const construire = (type: Tendance["type"], nom: string, sel: typeof textes): Tendance => {
    const rec = sel.filter((x) => x.recent);
    const anciens = sel.filter((x) => !x.recent && new Date(x.l.date).getTime() >= debut).length;
    const cites = [...villes.entries()].filter(([k]) => rec.some((x) => x.t.includes(` ${k} `))).map(([, v]) => v).sort((a, b) => b.sites - a.sites).slice(0, 6);
    return {
      type, nom, recents: rec.length, habituel: joursRef >= 7 ? Math.round((anciens / joursRef) * FENETRE * 10) / 10 : 0,
      sources: new Set(rec.map((x) => (x.l.source || hote(x.l.url)).toLowerCase())).size, villes: cites,
      articles: rec.slice(0, 5).map((x) => ({ titre: x.l.titre, url: x.l.url, source: x.l.source, date: x.l.date })),
    };
  };
  const mesures: Tendance[] = [];
  for (const en of entites(cfg)) {
    const sel = textes.filter((x) => en.formes.some((f) => x.t.includes(` ${f} `)));
    if (sel.length) mesures.push(construire(en.type, en.nom, sel));
  }
  const sujets = new Map<string, { nom: string; sel: typeof textes }>();
  for (const x of textes) for (const s of x.l.sujets ?? []) { const k = norm(s); if (!k) continue; const g = sujets.get(k) ?? { nom: s, sel: [] }; if (/^[A-ZÀ-Ý0-9]/.test(s) && !/^[A-ZÀ-Ý0-9]/.test(g.nom)) g.nom = s; g.sel.push(x); sujets.set(k, g); }
  for (const g of sujets.values()) mesures.push(construire("sujet", g.nom, g.sel));
  mesures.sort((a, b) => b.recents - a.recents || a.nom.localeCompare(b.nom));
  return { etat: e, mesures };
}

export const estEmergent = (m: Tendance, r: Reglages) => m.recents >= r.minimum && m.sources >= r.sources_min && m.recents >= r.facteur * Math.max(m.habituel, 0.5);

/** Tendances à signaler dans la prochaine édition : détectées maintenant et pas signalées depuis trois semaines. */
export async function aSignaler(tenantId: number, cfg: Cfg): Promise<Tendance[]> {
  try {
    const r = reglages(cfg);
    if (!r.actif) return [];
    const { etat: e, mesures } = await mesurer(tenantId, cfg);
    if (!e.pret) return [];
    const q = sql();
    const out: Tendance[] = [];
    for (const m of mesures.filter((x) => estEmergent(x, r))) {
      const deja = (await q`SELECT id, emis_le, commentaire AS analyse FROM tendances WHERE tenant_id = ${tenantId} AND type = ${m.type} AND lower(nom) = lower(${m.nom})
        AND detecte_le > now() - make_interval(days => ${SILENCE}) ORDER BY detecte_le DESC LIMIT 1`) as { id: number; emis_le: string | null; analyse: string | null }[];
      if (deja[0]?.emis_le) continue;
      if (deja[0]) await q`UPDATE tendances SET recents = ${m.recents}, habituel = ${m.habituel}, sources = ${m.sources}, villes = ${JSON.stringify(m.villes)}::jsonb, articles = ${JSON.stringify(m.articles)}::jsonb WHERE id = ${deja[0].id}`;
      else await q`INSERT INTO tendances (tenant_id, type, nom, recents, habituel, sources, villes, articles)
        VALUES (${tenantId}, ${m.type}, ${m.nom}, ${m.recents}, ${m.habituel}, ${m.sources}, ${JSON.stringify(m.villes)}::jsonb, ${JSON.stringify(m.articles)}::jsonb)`;
      out.push({ ...m, analyse: deja[0]?.analyse ?? null });
    }
    return out.sort((a, b) => b.recents / Math.max(b.habituel, 0.5) - a.recents / Math.max(a.habituel, 0.5)).slice(0, 3);
  } catch (e) { console.error("aSignaler", e); return []; }
}

export async function noterAnalyses(tenantId: number, analyses: { nom: string; analyse: string }[]) {
  for (const a of analyses) await sql()`UPDATE tendances SET commentaire = ${a.analyse.trim().slice(0, 600)} WHERE tenant_id = ${tenantId} AND lower(nom) = lower(${a.nom.trim()}) AND emis_le IS NULL`;
}

/** Après un envoi réel : les tendances en attente sont considérées comme signalées. */
export async function marquerEmises(tenantId: number) {
  try { await sql()`UPDATE tendances SET emis_le = now() WHERE tenant_id = ${tenantId} AND emis_le IS NULL AND detecte_le > now() - make_interval(days => ${SILENCE})`; } catch (e) { console.error("marquerEmises", e); }
}

export type TendanceArchivee = Tendance & { id: number; detecte_le: string; emis_le: string | null };
export async function journal(tenantId: number, n = 30): Promise<TendanceArchivee[]> {
  return (await sql()`SELECT id, type, nom, recents, habituel::float AS habituel, sources, villes, articles, commentaire AS analyse, detecte_le, emis_le FROM tendances WHERE tenant_id = ${tenantId} ORDER BY detecte_le DESC LIMIT ${n}`) as TendanceArchivee[];
}

export const LIBELLE: Record<Tendance["type"], string> = { concurrent: "Concurrent", fournisseur: "Fournisseur", partenaire: "Partenaire", sujet: "Sujet" };
export function phrase(m: Tendance): string {
  const hab = m.habituel < 0.5 ? "jamais ou presque d'habitude" : `contre ${String(m.habituel).replace(".", ",")} d'habitude`;
  return `${m.recents} articles en ${FENETRE} jours dans ${m.sources} source${m.sources > 1 ? "s" : ""}, ${hab}`;
}
