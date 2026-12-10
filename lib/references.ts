/* Le dossier d'entreprise est la seule référence : concurrents, fournisseurs / marques, partenaires, implantations,
   organismes à surveiller ; la page Sources, celle des flux lus chaque matin.
   Les thèmes et les consignes y renvoient au lieu de recopier les listes. Générique : aucun nom de client ici. */

import { vue } from "./themes";

type Cfg = Record<string, any>;

export const RENVOIS: Record<string, string> = {
  concurrents: "les concurrents du dossier d'entreprise",
  fournisseurs: "les fournisseurs et marques du dossier d'entreprise",
  marques: "identique à {fournisseurs}",
  partenaires: "les partenaires du dossier d'entreprise",
  implantations: "le nombre de sites et les départements les plus denses",
  organismes: "les organismes à surveiller du dossier d'entreprise (importance haute d'abord)",
  sources: "les sources (flux) actives de la page Sources",
};
/** Renvois remplis ailleurs (par la compétence ou le gabarit du mail) : à ne pas signaler comme inconnus. */
const AUTRES = new Set(["periode", "période", "theme", "thème", "nom_agent", "entreprise", "date"]);

export const AUTO: Record<string, string> = { concurrents: "les concurrents", fournisseurs: "les fournisseurs et marques", partenaires: "les partenaires" };

const uniq = (l: string[]) => { const vus = new Set<string>(); return l.filter((x) => { const k = x.trim().toLowerCase(); if (!k || vus.has(k)) return false; vus.add(k); return true; }); };

export function listes(cfg: Cfg) {
  const e = cfg?.entreprise ?? {};
  const concurrents: { nom: string; recherche: string }[] = ((e.concurrents ?? []) as Cfg[]).filter((x) => String(x.nom ?? "").trim()).map((x) => ({ nom: String(x.nom).trim(), recherche: String(x.recherche ?? "").trim() || String(x.nom).trim() }));
  // Fournisseurs : texte libre, un nom par ligne (les longues phrases ne sont pas des noms).
  const fournisseurs = uniq(Array.isArray(e.fournisseurs) ? (e.fournisseurs as Cfg[]).map((x) => String(x?.nom ?? "").trim()) : String(e.fournisseurs ?? "").split(/\r?\n|;/).map((x) => x.trim()).filter((x) => x && x.length <= 60));
  const partenaires: { nom: string; type: string }[] = ((e.partenaires ?? []) as Cfg[]).filter((x) => String(x.nom ?? "").trim()).map((x) => ({ nom: String(x.nom).trim(), type: String(x.type ?? "").trim() }));
  const imp = (e.implantations ?? []) as Cfg[];
  const depts = new Map<string, number>();
  for (const x of imp) { const d = /^\d{5}$/.test(String(x.cp ?? "")) ? String(x.cp).slice(0, 2) : ""; if (d) depts.set(d, (depts.get(d) ?? 0) + 1); }
  const top = [...depts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d, n]) => `${d} (${n})`);
  const implantations = imp.length ? `${imp.length} site${imp.length > 1 ? "s" : ""}${depts.size ? ` dans ${depts.size} département${depts.size > 1 ? "s" : ""}, les plus denses : ${top.join(", ")}` : ""}` : "";
  // Organismes : importance haute d'abord, dans l'ordre du dossier.
  const em = ((e.emetteurs ?? []) as Cfg[]).filter((x) => String(x.nom ?? "").trim());
  const organismes = uniq([...em.filter((x) => /haute/i.test(String(x.importance ?? ""))), ...em.filter((x) => !/haute/i.test(String(x.importance ?? "")))].map((x) => String(x.nom).trim()));
  const sources = uniq(vue(cfg ?? {}).sources.filter((x) => x.actif).map((x) => x.nom));
  return { concurrents, fournisseurs, partenaires, implantations, organismes, sources };
}

function valeurs(cfg: Cfg): Record<string, string> {
  const l = listes(cfg);
  return {
    concurrents: l.concurrents.map((x) => x.nom).join(", "),
    fournisseurs: l.fournisseurs.join(", "),
    marques: l.fournisseurs.join(", "),
    partenaires: l.partenaires.map((x) => x.nom).join(", "),
    implantations: l.implantations,
    organismes: l.organismes.join(", "),
    sources: l.sources.join(", "),
  };
}

/** Remplace {concurrents}, {fournisseurs}, {marques}, {partenaires}, {implantations}, {organismes}, {sources} ; laisse les autres accolades intactes. */
export function resoudreTexte(texte: string, cfg: Cfg): string {
  const v = valeurs(cfg);
  return String(texte ?? "").replace(/\{(concurrents|fournisseurs|marques|partenaires|implantations|organismes|sources)\}/g, (_, k: string) => v[k] || "(non renseigné dans le dossier d'entreprise)");
}

/** Mots-clés ajoutés à un thème relié au dossier d'entreprise. */
export function motsAuto(theme: Cfg, cfg: Cfg): string[] {
  const l = listes(cfg);
  if (theme?.auto === "concurrents") return l.concurrents.map((x) => x.recherche);
  if (theme?.auto === "fournisseurs") return l.fournisseurs;
  if (theme?.auto === "partenaires") return l.partenaires.map((x) => x.nom);
  return [];
}

/** Configuration telle que Claude la lit : consignes résolues, thèmes au format « sections + recherches », sources à part. */
export function resoudre(cfg: Cfg): Cfg {
  const c = structuredClone(cfg ?? {}) as Cfg;
  for (const k of Object.keys(c.consignes ?? {})) if (typeof c.consignes[k] === "string") c.consignes[k] = resoudreTexte(c.consignes[k], cfg);
  const v = vue(cfg);
  c.themes = v.themes.map((t) => ({ ...t, recherches: t.recherches.map((r) => ({ ...r, mots_cles: uniq([...motsAuto(r, cfg), ...r.mots_cles]) })) }));
  c.sources = v.sources;
  return c;
}

export type Controle = { libelle: string; detail: string; lien: "themes" | "consignes" | "entreprise" };

/** Écarts entre le dossier d'entreprise, les thèmes et les consignes. */
export function controles(cfg: Cfg): Controle[] {
  const out: Controle[] = [];
  const l = listes(cfg);
  const themes = vue(cfg).themes.filter((t) => t.actif).flatMap((t) => t.recherches.filter((r) => r.actif).map((r) => ({ ...r, nom: r.nom === t.nom ? r.nom : `${t.nom} › ${r.nom}` }))) as Cfg[];
  const consignes = (cfg?.consignes ?? {}) as Record<string, string>;
  const mots = themes.flatMap((t) => [...motsAuto(t, cfg), ...((t.mots_cles ?? []) as string[])]).map((m) => m.toLowerCase());
  const couvert = (nom: string, terme = nom) => mots.some((m) => m.includes(nom.toLowerCase()) || m.includes(terme.toLowerCase()) || nom.toLowerCase().includes(m.replace(/^réseau /, "")) && m.length >= 5);

  const nonSuivis = l.concurrents.filter((x) => !couvert(x.nom, x.recherche)).map((x) => x.nom);
  if (nonSuivis.length) out.push({ libelle: `${nonSuivis.length} concurrent${nonSuivis.length > 1 ? "s" : ""} du dossier d'entreprise suivi${nonSuivis.length > 1 ? "s" : ""} par aucun thème`, detail: `${nonSuivis.join(", ")}. Reliez une recherche aux concurrents (Thèmes › une recherche › « Compléter automatiquement »).`, lien: "themes" });

  const familles: [string, string[]][] = [["concurrents", l.concurrents.map((x) => x.nom)], ["fournisseurs", l.fournisseurs], ["partenaires", l.partenaires.map((x) => x.nom)], ["organismes", l.organismes], ["sources", l.sources]];
  for (const [cle, texte] of Object.entries(consignes)) {
    if (typeof texte !== "string") continue;
    const bas = texte.toLowerCase();
    for (const [fam, noms] of familles) {
      const cites = noms.filter((n) => n.length >= 4 && bas.includes(n.toLowerCase()));
      const renvoi = fam === "fournisseurs" ? /\{(fournisseurs|marques)\}/.test(texte) : texte.includes(`{${fam}}`);
      if (cites.length >= 3 && !renvoi) out.push({ libelle: `La consigne « ${cle.replace(/_/g, " ")} » recopie une liste à la main`, detail: `Elle cite ${cites.length} ${fam} sur ${noms.length}. Remplacez la liste par {${fam}} : elle suivra ${fam === "sources" ? "la page Sources" : "le dossier d'entreprise"}.`, lien: "consignes" });
    }
    const inconnus = [...texte.matchAll(/\{([a-zA-Zéèêàç_]{3,30})\}/g)].map((m) => m[1]).filter((k) => !(k in RENVOIS) && !AUTRES.has(k.toLowerCase()));
    if (inconnus.length) out.push({ libelle: `Renvoi inconnu dans la consigne « ${cle.replace(/_/g, " ")} »`, detail: `{${[...new Set(inconnus)].join("}, {")}} n'existe pas. Renvois possibles : {${Object.keys(RENVOIS).join("}, {")}}.`, lien: "consignes" });
  }
  const renvoisVides = [...new Set(Object.values(consignes).filter((x) => typeof x === "string").flatMap((texte) => ["concurrents", "fournisseurs", "marques", "partenaires", "implantations", "organismes", "sources"].filter((k) => texte.includes(`{${k}}`) && !valeurs(cfg)[k])))];
  if (renvoisVides.length) out.push({ libelle: "Dossier d'entreprise à compléter", detail: `Les consignes y renvoient pour : ${renvoisVides.join(", ")}. Tant que ces listes sont vides, Echo travaille sans elles.`, lien: "entreprise" });
  const vides = themes.filter((t) => t.auto && !motsAuto(t, cfg).length);
  if (vides.length) out.push({ libelle: `${vides.length} recherche${vides.length > 1 ? "s" : ""} en attente du dossier d'entreprise`, detail: `${vides.map((t) => `« ${t.nom} »`).join(", ")} : renseignez ${[...new Set(vides.map((t) => AUTO[t.auto] ?? t.auto))].join(", ")} dans le dossier d'entreprise, ils se rempliront seuls.`, lien: "entreprise" });
  return out;
}
