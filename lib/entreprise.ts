/* Lecture tolérante du dossier d'entreprise : les anciens champs texte (un élément par ligne) deviennent des lignes de tableau. */
type Cfg = Record<string, any>;
type Ligne = Record<string, string>;

const lignesTexte = (v: unknown) => String(v ?? "").split(/\r?\n/).map((x) => x.replace(/^[-•*]\s*/, "").trim()).filter(Boolean);
const propre = (l: Ligne[], cles: string[]) => l.map((x) => Object.fromEntries(cles.map((k) => [k, String(x?.[k] ?? "").trim()])));

export function tableau(v: unknown, cles: string[]): Ligne[] {
  if (Array.isArray(v)) return propre(v as Ligne[], cles);
  return lignesTexte(v).map((t) => ({ ...Object.fromEntries(cles.map((k) => [k, ""])), [cles[0]]: t }));
}

export const COLS = {
  implantations: ["nom", "adresse", "cp", "ville"],
  concurrents: ["nom", "recherche", "menace", "note"],
  fournisseurs: ["nom", "type", "importance", "note"],
  partenaires: ["nom", "type", "lien", "note"],
  chiffres_cles: ["indicateur", "valeur", "precision"],
  projets: ["projet", "echeance", "responsable", "detail"],
  calendrier: ["date", "libelle"],
  emetteurs: ["nom", "site", "categorie", "importance"],
  pages: ["nom", "url", "type"],
} as const;

export function dossier(e: Cfg) {
  const out: Record<string, Ligne[]> = {};
  for (const [k, cles] of Object.entries(COLS)) out[k] = tableau(e?.[k], [...cles]);
  if (!Array.isArray(e?.implantations)) out.implantations = [];
  return out as Record<keyof typeof COLS, Ligne[]>;
}
