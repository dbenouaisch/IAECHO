// Garde-fou : un même article ne paraît jamais deux fois dans un mail, même si deux recherches l'ont ramené
// et que l'analyse ne l'a pas vu. Deux articles sont le même s'ils ont la même adresse (aux paramètres de
// suivi près) ou le même titre (titres d'au moins 25 caractères, pour ne pas confondre « Actualités »).
import { sansAccents } from "./texte";

const SUIVI = /^(utm_[a-z]+|fbclid|gclid|mc_cid|mc_eid|xtor|at_medium|at_campaign|cmpid|ref)$/i;

export function cleUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url.trim());
    const params = [...u.searchParams.entries()].filter(([k]) => !SUIVI.test(k)).sort(([a], [b]) => a.localeCompare(b));
    const q = params.length ? "?" + params.map(([k, v]) => `${k}=${v}`).join("&") : "";
    return u.hostname.toLowerCase().replace(/^www\./, "") + u.pathname.replace(/\/+$/, "").toLowerCase() + q;
  } catch {
    return url.trim().toLowerCase();
  }
}

export function cleTitre(titre?: string | null): string | null {
  const t = sansAccents(String(titre ?? ""))
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return t.length >= 25 ? t : null;
}

type Article = { titre: string; url?: string | null; score?: number | null };

/** Retire les doublons en gardant, pour chaque article, l'exemplaire le mieux noté (le premier à égalité). */
export function sansDoublons<T extends Article>(articles: T[]): { articles: T[]; retires: string[] } {
  const garde: T[] = [];
  const cles: Set<string>[] = []; // adresses et titres de tous les exemplaires vus pour chaque article gardé
  const retires: string[] = [];
  for (const a of articles) {
    const k = [cleUrl(a.url) && "u:" + cleUrl(a.url), cleTitre(a.titre) && "t:" + cleTitre(a.titre)].filter(Boolean) as string[];
    const i = cles.findIndex((s) => k.some((x) => s.has(x)));
    if (i < 0) { garde.push(a); cles.push(new Set(k)); continue; }
    k.forEach((x) => cles[i].add(x));
    if ((a.score ?? 0) > (garde[i].score ?? 0)) { retires.push(garde[i].titre); garde[i] = a; }
    else retires.push(a.titre);
  }
  return { articles: garde, retires };
}
