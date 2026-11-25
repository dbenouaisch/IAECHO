/* Thèmes, recherches et sources.
   Un THÈME est une section du mail. Une RECHERCHE est une unité de collecte sur le web, rattachée à un thème.
   Les SOURCES sont les flux RSS lus chaque matin, tous thèmes confondus.
   L'ancien format (un thème = ses mots-clés + ses flux) reste lisible : vue() le présente dans le nouveau. Générique. */

type Cfg = Record<string, any>;

export type Recherche = { id: string; nom: string; actif: boolean; priorite: "haute" | "normale"; mots_cles: string[]; precision: string[]; exclure: string[]; auto: string };
export type Theme = { id: string; nom: string; actif: boolean; priorite: "haute" | "normale"; anciens_noms: string[]; recherches: Recherche[]; fenetre_jours: number };
export type Source = { url: string; nom: string; actif: boolean; filtre: "tout" | "pertinent"; exclure: string[]; theme?: string; fenetre_jours: number };

/** Fenêtre « jamais vu » : un contenu de moins de N jours qu'Echo n'a encore jamais rencontré compte comme nouveau (0 = fraîcheur habituelle). */
export const fenetre = (v: unknown): number => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 2 ? Math.min(n, 30) : 0; };

const liste = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : []);
const prio = (v: unknown): "haute" | "normale" => (v === "haute" ? "haute" : "normale");
const hote = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

export function estNouveau(cfg: Cfg): boolean {
  return Array.isArray(cfg?.sources) || ((cfg?.themes ?? []) as Cfg[]).some((t) => Array.isArray(t.recherches));
}

function recherche(r: Cfg, i: number, themeId: string): Recherche {
  return { id: String(r.id || `${themeId}_r${i + 1}`), nom: String(r.nom ?? "").trim() || `Recherche ${i + 1}`, actif: r.actif !== false, priorite: prio(r.priorite),
    mots_cles: liste(r.mots_cles), precision: liste(r.precision), exclure: liste(r.exclure), auto: ["concurrents", "fournisseurs", "partenaires"].includes(r.auto) ? r.auto : "" };
}

/** La configuration vue dans le nouveau format, quel que soit le format enregistré. */
export function vue(cfg: Cfg): { themes: Theme[]; sources: Source[] } {
  const bruts = (cfg?.themes ?? []) as Cfg[];
  if (estNouveau(cfg)) {
    return {
      themes: bruts.map((t) => ({ id: String(t.id), nom: String(t.nom ?? ""), actif: t.actif !== false, priorite: prio(t.priorite), anciens_noms: liste(t.anciens_noms), fenetre_jours: fenetre(t.fenetre_jours),
        recherches: ((t.recherches ?? []) as Cfg[]).map((r, i) => recherche(r, i, String(t.id))) })),
      sources: ((cfg.sources ?? []) as Cfg[]).filter((s) => String(s.url ?? "").trim()).map((s) => ({ url: String(s.url).trim(), nom: String(s.nom ?? "").trim() || hote(String(s.url)), actif: s.actif !== false && s.actif !== "non",
        filtre: s.filtre === "pertinent" ? "pertinent" : "tout", exclure: Array.isArray(s.exclure) ? liste(s.exclure) : String(s.exclure ?? "").split(",").map((x) => x.trim()).filter(Boolean), fenetre_jours: fenetre(s.fenetre_jours) })),
    };
  }
  // Ancien format : chaque thème porte ses mots-clés (une recherche) et ses flux (des sources).
  const sources: Source[] = [];
  const themes = bruts.map((t): Theme => {
    const aRecherche = liste(t.mots_cles).length > 0 || !!t.auto;
    for (const u of liste(t.sources_rss)) if (!sources.some((s) => s.url === u)) sources.push({ url: u, nom: hote(u), actif: t.actif !== false, filtre: aRecherche ? "pertinent" : "tout", exclure: aRecherche ? [] : liste(t.exclure), theme: String(t.nom ?? "") , fenetre_jours: 0 });
    return { id: String(t.id), nom: String(t.nom ?? ""), actif: t.actif !== false, priorite: prio(t.priorite), anciens_noms: [], fenetre_jours: 0,
      recherches: aRecherche ? [recherche({ ...t, id: `${t.id}_r1` }, 0, String(t.id))] : [] };
  });
  return { themes, sources };
}

/** Passe la configuration au nouveau format, sur place (sans effet si elle y est déjà). */
export function convertir(cfg: Cfg): void {
  if (estNouveau(cfg)) { cfg.sources = cfg.sources ?? []; for (const t of cfg.themes ?? []) t.recherches = t.recherches ?? []; return; }
  const v = vue(cfg);
  cfg.themes = v.themes;
  cfg.sources = v.sources.map(({ theme: _t, ...s }) => s);
}

/** Ancien nom de thème (ou nom d'une recherche) → nom du thème actuel, pour l'historique et les retours. */
export function alias(cfg: Cfg): (nom: string) => string {
  const m = new Map<string, string>();
  for (const t of vue(cfg).themes) {
    for (const a of t.anciens_noms) m.set(a.toLowerCase(), t.nom);
    for (const r of t.recherches) if (!m.has(r.nom.toLowerCase())) m.set(r.nom.toLowerCase(), t.nom);
  }
  for (const t of vue(cfg).themes) m.set(t.nom.toLowerCase(), t.nom);
  return (nom: string) => m.get(String(nom ?? "").toLowerCase()) ?? nom;
}

/** Regroupe des lignes par thème actuel en additionnant les compteurs. */
export function regrouper<T extends Record<string, any>>(lignes: T[], cfg: Cfg, cle: keyof T, sommes: (keyof T)[]): T[] {
  const a = alias(cfg);
  const out = new Map<string, T>();
  for (const l of lignes) {
    const nom = a(String(l[cle]));
    const e = out.get(nom);
    if (!e) out.set(nom, { ...l, [cle]: nom });
    else for (const s of sommes) (e as any)[s] = Number(e[s] ?? 0) + Number(l[s] ?? 0);
  }
  return [...out.values()];
}
