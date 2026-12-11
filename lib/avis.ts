import { ensureSchema, sql } from "./db";
import { randomToken } from "./crypto";

export const VALEURS = ["utile", "hors_sujet"] as const;
export type Valeur = (typeof VALEURS)[number];
/** Durée de validité d'un lien de retour. */
export const VALIDITE_JOURS = 60;

/** Adresse publique du serveur (domaine de production Vercel, ou ECHO_PUBLIC_URL). */
export function publicBase(): string {
  const v = process.env.ECHO_PUBLIC_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "localhost:3000";
  return (v.startsWith("http") ? v : `https://${v}`).replace(/\/$/, "");
}

export async function creerLiens(
  tenantId: number,
  mode: string,
  email: string,
  articles: { titre: string; url?: string; theme?: string; source?: string; score?: number }[],
  origine: "article" | "tendance" | "suivi" = "article",
) {
  const base = publicBase();
  const lignes = articles.map((a) => ({
    id: randomToken(12), tenant_id: tenantId, email: email.toLowerCase(), titre: a.titre.slice(0, 400), url: a.url ?? null,
    theme: a.theme ?? null, mode, source: a.source?.slice(0, 120) ?? null, score: a.score ?? null, origine,
  }));
  // Une seule écriture pour tout le mail (au lieu d'une par article).
  if (lignes.length) await sql()`INSERT INTO avis_liens (id, tenant_id, email, titre, url, theme, mode, source, score, origine)
    SELECT id, tenant_id, email, titre, url, theme, mode, source, score, origine
    FROM jsonb_to_recordset(${JSON.stringify(lignes)}::jsonb) AS x(id text, tenant_id int, email text, titre text, url text, theme text, mode text, source text, score int, origine text)`;
  return articles.map((a, i) => {
    const id = lignes[i].id;
    return { titre: a.titre, utile: `${base}/a/${id}/utile`, hors_sujet: `${base}/a/${id}/hors-sujet`, lire: a.url && /^https?:\/\//i.test(a.url) ? `${base}/l/${id}` : undefined };
  });
}

export async function lien(id: string) {
  await ensureSchema();
  const rows = (await sql()`SELECT l.id, l.tenant_id, l.titre, l.url, l.theme, l.created_at, t.nom AS client,
      (SELECT c.data->'identite' FROM configs c WHERE c.tenant_id = l.tenant_id AND c.statut = 'publie' ORDER BY c.version DESC LIMIT 1) AS identite,
      a.valeur
    FROM avis_liens l JOIN tenants t ON t.id = l.tenant_id LEFT JOIN avis a ON a.lien_id = l.id
    WHERE l.id = ${id} AND l.created_at > now() - make_interval(days => ${VALIDITE_JOURS})`) as Record<string, unknown>[];
  return rows[0] ?? null;
}

/** Un seul avis par lien : le dernier clic l'emporte. */
export async function enregistrer(id: string, valeur: Valeur) {
  const l = await lien(id);
  if (!l) return false;
  await sql()`INSERT INTO avis (lien_id, tenant_id, valeur) VALUES (${id}, ${l.tenant_id as number}, ${valeur})
    ON CONFLICT (lien_id) DO UPDATE SET valeur = EXCLUDED.valeur, updated_at = now()`;
  return true;
}

export async function statsParTheme(tenantId: number, jours = 30) {
  return (await sql()`SELECT COALESCE(l.theme, '—') AS theme,
      count(*) FILTER (WHERE a.valeur = 'utile')::int AS utile,
      count(*) FILTER (WHERE a.valeur = 'hors_sujet')::int AS hors_sujet
    FROM avis a JOIN avis_liens l ON l.id = a.lien_id
    WHERE a.tenant_id = ${tenantId} AND a.updated_at > now() - make_interval(days => ${jours})
    GROUP BY 1 ORDER BY hors_sujet DESC, utile DESC`) as { theme: string; utile: number; hors_sujet: number }[];
}

export async function recents(tenantId: number, jours = 30, limite = 100) {
  return (await sql()`SELECT a.lien_id, a.valeur, a.updated_at, l.titre, l.url, l.theme, l.email, l.mode
    FROM avis a JOIN avis_liens l ON l.id = a.lien_id
    WHERE a.tenant_id = ${tenantId} AND a.updated_at > now() - make_interval(days => ${jours})
    ORDER BY a.updated_at DESC LIMIT ${limite}`) as Record<string, string>[];
}

/* ——— Préférences par lecteur ——— */

type AvisLigne = { email: string; valeur: "utile" | "hors_sujet"; titre: string; url: string | null; theme: string | null; updated_at: string };

/** Seuil de convergence : un « hors sujet » ne pèse sur tous que si au moins 2 lecteurs différents vont dans le même sens. */
export const CONVERGENCE = 2;

/**
 * Retours organisés pour la notation par destinataire :
 * - par_lecteur : les avis de chacun, qui ne jouent que sur son propre mail ;
 * - collectif : ce qui s'applique à tous (avis donnés dans la console par l'administrateur, et convergences d'au moins 2 lecteurs).
 */
export async function preferences(tenantId: number, jours = 30) {
  const rows = (await sql()`SELECT lower(l.email) AS email, a.valeur, l.titre, l.url, l.theme, a.updated_at
    FROM avis a JOIN avis_liens l ON l.id = a.lien_id
    WHERE a.tenant_id = ${tenantId} AND a.updated_at > now() - make_interval(days => ${jours}) AND l.mode = 'reel' AND l.email IS NOT NULL
    ORDER BY a.updated_at DESC`) as AvisLigne[];

  const art = (r: AvisLigne) => ({ titre: r.titre, theme: r.theme, url: r.url });
  const lecteurs = rows.filter((r) => r.email !== "console");
  const console = rows.filter((r) => r.email === "console");

  const par_lecteur: Record<string, { utile: ReturnType<typeof art>[]; hors_sujet: ReturnType<typeof art>[]; par_theme: Record<string, { utile: number; hors_sujet: number }> }> = {};
  for (const r of lecteurs) {
    const p = (par_lecteur[r.email] ??= { utile: [], hors_sujet: [], par_theme: {} });
    p[r.valeur].push(art(r));
    const th = (p.par_theme[r.theme ?? "—"] ??= { utile: 0, hors_sujet: 0 });
    th[r.valeur]++;
  }

  // Convergences : même article (URL ou titre) ou même thème majoritairement jugé hors sujet par au moins 2 lecteurs distincts.
  const parCle = new Map<string, { article: ReturnType<typeof art>; utile: Set<string>; hors_sujet: Set<string> }>();
  for (const r of lecteurs) {
    const k = (r.url || r.titre).toLowerCase();
    const e = parCle.get(k) ?? { article: art(r), utile: new Set<string>(), hors_sujet: new Set<string>() };
    e[r.valeur].add(r.email);
    parCle.set(k, e);
  }
  const articles_convergents = [...parCle.values()]
    .filter((e) => e.hors_sujet.size >= CONVERGENCE || e.utile.size >= CONVERGENCE)
    .map((e) => ({ ...e.article, valeur: e.hors_sujet.size >= e.utile.size ? "hors_sujet" : "utile", lecteurs: Math.max(e.hors_sujet.size, e.utile.size) }));

  const themes = new Map<string, Map<string, { u: number; h: number }>>();
  for (const r of lecteurs) {
    const t = themes.get(r.theme ?? "—") ?? new Map<string, { u: number; h: number }>();
    const x = t.get(r.email) ?? { u: 0, h: 0 };
    if (r.valeur === "utile") x.u++; else x.h++;
    t.set(r.email, x);
    themes.set(r.theme ?? "—", t);
  }
  const themes_convergents = [...themes.entries()].map(([theme, m]) => {
    const contre = [...m.values()].filter((x) => x.h > x.u).length;
    const pour = [...m.values()].filter((x) => x.u > x.h).length;
    return { theme, lecteurs_hors_sujet: contre, lecteurs_utile: pour };
  }).filter((t) => t.lecteurs_hors_sujet >= CONVERGENCE || t.lecteurs_utile >= CONVERGENCE);

  return {
    jours,
    regle: `Notation par destinataire. Note de base = pertinence pour l'entreprise. Pour CHAQUE destinataire : ±1 point si l'article ressemble à un article qu'il a lui-même jugé utile / hors sujet (par_lecteur[son e-mail]) ; ces avis ne touchent pas les autres lecteurs. S'appliquent à tous : les avis « console » (décision de l'administrateur) et les convergences (même sujet ou même thème jugé hors sujet ou utile par au moins ${CONVERGENCE} lecteurs). Chaque ajustement est borné à ±1 au total, note finale entre 1 et 5.`,
    par_lecteur,
    collectif: {
      console: console.map((r) => ({ ...art(r), valeur: r.valeur })),
      articles_convergents,
      themes_convergents,
    },
  };
}
