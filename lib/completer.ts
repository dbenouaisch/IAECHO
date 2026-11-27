import { saveWorking, working } from "./config";
import { convertir } from "./themes";

export type Complement = {
  sources?: { url: string; nom: string; filtre?: "tout" | "pertinent"; jamais_vu?: boolean }[];
  organismes?: { nom: string; site?: string; categorie?: string; importance?: string }[];
  themes_jamais_vu?: { theme: string; jours: number }[];
  sources_jamais_vu?: string[];
  pages?: { nom: string; url: string; type?: string }[];
};

const dom = (x: string) => x.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "").toLowerCase();

/** Ajoute des sources et des organismes au brouillon (créé depuis la version publiée s'il n'existe pas), sans rien retirer ni remplacer. */
export async function completerVeille(tenantId: number, c: Complement, note?: string) {
  const { v } = await working(tenantId);
  if (!v) return { modifie: false, erreur: "Aucune configuration pour ce client." };
  const data = structuredClone(v.data) as Record<string, any>;
  convertir(data);
  const urls = new Set((data.sources as any[]).map((x) => String(x.url)));
  const ajoutS = (c.sources ?? []).filter((x) => !urls.has(x.url) && urls.add(x.url));
  data.sources.push(...ajoutS.map((x) => ({ url: x.url, nom: x.nom.slice(0, 80), actif: true, filtre: x.filtre === "tout" ? "tout" : "pertinent", exclure: [], fenetre_jours: x.jamais_vu ? 14 : 0 })));
  let reglees = 0;
  for (const u of c.sources_jamais_vu ?? []) { const s = (data.sources as any[]).find((x) => x.url === u); if (s && !s.fenetre_jours) { s.fenetre_jours = 14; reglees++; } }
  data.entreprise = data.entreprise ?? {};
  const em: any[] = Array.isArray(data.entreprise.emetteurs) ? data.entreprise.emetteurs : [];
  const noms = new Set(em.map((x) => String(x.nom).toLowerCase()));
  const ajoutO = (c.organismes ?? []).filter((x) => x.nom.trim() && !noms.has(x.nom.trim().toLowerCase()) && noms.add(x.nom.trim().toLowerCase()));
  data.entreprise.emetteurs = [...em, ...ajoutO.map((x) => ({ nom: x.nom.trim().slice(0, 120), site: dom(x.site ?? ""), categorie: String(x.categorie ?? "").slice(0, 40), importance: /haute/i.test(x.importance ?? "") ? "Haute" : "Normale" }))];
  const pg: any[] = Array.isArray(data.entreprise.pages) ? data.entreprise.pages : [];
  const pagesConnues = new Set(pg.map((x) => String(x.url)));
  const ajoutP = (c.pages ?? []).filter((x) => /^https?:\/\//i.test(x.url) && !pagesConnues.has(x.url) && pagesConnues.add(x.url));
  data.entreprise.pages = [...pg, ...ajoutP.map((x) => ({ nom: x.nom.trim().slice(0, 120), url: x.url.trim().slice(0, 300), type: String(x.type ?? "").slice(0, 40) }))];
  const regles: string[] = [];
  for (const r of c.themes_jamais_vu ?? []) {
    const t = (data.themes as any[]).find((x) => x.id === r.theme || String(x.nom).toLowerCase() === r.theme.trim().toLowerCase());
    if (t && (t.fenetre_jours ?? 0) !== r.jours) { t.fenetre_jours = r.jours; regles.push(`${t.nom} : ${r.jours} jours`); }
  }
  if (!ajoutS.length && !ajoutO.length && !ajoutP.length && !regles.length && !reglees) return { modifie: false, message: "Tout était déjà présent." };
  await saveWorking(tenantId, data, note ?? `Veille complétée : ${ajoutS.length} source(s), ${ajoutO.length} organisme(s)${ajoutP.length ? `, ${ajoutP.length} page(s) surveillée(s)` : ""}${regles.length || reglees ? ", fenêtre « jamais vu »" : ""}`);
  return { modifie: true, sources_ajoutees: ajoutS.length, organismes_ajoutes: ajoutO.length, pages_ajoutees: ajoutP.length, themes_jamais_vu: regles, sources_jamais_vu: reglees, suite: "Modification enregistrée dans le brouillon : à publier dans la console." };
}
