import { sql } from "./db";
import type { Cfg } from "./config";
import { vue } from "./themes";

/**
 * Reprise de l'édition du jour pour un envoi immédiat, sans nouvelle collecte ni nouvelle analyse.
 * Chaque mail composé en mode réel est conservé (articles, essentiel, décisions, dossiers, récap). Un destinataire qui n'a encore
 * rien reçu aujourd'hui reçoit les articles du jour de ses thèmes, avec l'essentiel du lecteur dont les thèmes ressemblent le plus aux siens.
 */

type Composition = {
  essentiel?: { sujet?: string; texte: string }[];
  articles?: Record<string, any>[];
  decisions?: Record<string, any>[];
  dossiers?: Record<string, any>[];
  suivis?: Record<string, any>[];
  recap?: Record<string, any>;
};

const debutJourParis = () => sql()`SELECT (date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris') AS d`;

export async function enregistrerComposition(tenantId: number, email: string, donnees: Composition) {
  if (!donnees.articles?.length) return;
  await sql()`INSERT INTO compositions (tenant_id, email, donnees) VALUES (${tenantId}, ${email.toLowerCase()}, ${JSON.stringify(donnees)}::jsonb)`;
  await sql()`DELETE FROM compositions WHERE tenant_id = ${tenantId} AND created_at < now() - interval '14 days'`;
}

const cleArticle = (a: Record<string, any>) => String(a.url || a.titre || "").split("#")[0].toLowerCase();

/** Thèmes (noms) d'un destinataire de la configuration : null = tous. */
export function themesDe(cfg: Cfg, email: string): Set<string> | null {
  const d = ((cfg.destinataires ?? []) as Cfg[]).find((x) => String(x.email || "").trim().toLowerCase() === email);
  if (!d || !Array.isArray(d.themes)) return null;
  return new Set(vue(cfg).themes.filter((t) => (d.themes as string[]).includes(t.id)).map((t) => t.nom));
}

export type Reprise = { donnees: Required<Pick<Composition, "essentiel" | "articles">> & Composition; lecteur_modele: string; deja_recu: number };

/** L'édition du jour adaptée à un destinataire, ou null s'il n'y a rien à reprendre (pas encore d'édition aujourd'hui). */
export async function reprendreEdition(tenantId: number, cfg: Cfg, email: string): Promise<Reprise | { erreur: string }> {
  const e = email.trim().toLowerCase();
  const [{ d }] = (await debutJourParis()) as { d: string }[];
  const deja = (await sql()`SELECT count(*)::int AS n FROM historique WHERE tenant_id = ${tenantId} AND date_envoi >= ${d}::timestamptz AND ${e} = ANY(destinataires)`) as { n: number }[];
  const comps = (await sql()`SELECT email, donnees FROM compositions WHERE tenant_id = ${tenantId} AND created_at >= ${d}::timestamptz ORDER BY created_at`) as { email: string; donnees: Composition }[];
  if (!comps.length) return { erreur: "Aucune édition composée aujourd'hui : faire une édition complète." };
  const siens = themesDe(cfg, e);
  const garde = (a: Record<string, any>) => !siens || siens.has(String(a.theme));
  // Articles du jour : réunion des mails composés, sans doublon, limités aux thèmes du destinataire.
  const vus = new Set<string>();
  let articles: Record<string, any>[] = [];
  for (const c of comps) for (const a of c.donnees.articles ?? []) { const k = cleArticle(a); if (!k || vus.has(k) || !garde(a)) continue; vus.add(k); articles.push(a); }
  const dest = ((cfg.destinataires ?? []) as Cfg[]).find((x) => String(x.email || "").trim().toLowerCase() === e);
  if (dest?.format === "essentiel") articles = articles.filter((a) => a.impact_niveau === "fort");
  const max = Number(cfg?.analyse?.max_articles) || 40;
  articles = articles.slice(0, max);
  // Modèle pour l'essentiel : le lecteur dont les articles recouvrent le plus ceux du destinataire.
  const cles = new Set(articles.map(cleArticle));
  const modele = [...comps].sort((a, b) => {
    const s = (c: typeof a) => (c.donnees.articles ?? []).filter((x) => cles.has(cleArticle(x))).length * 100 - (c.donnees.articles ?? []).filter((x) => !cles.has(cleArticle(x))).length;
    return s(b) - s(a);
  })[0];
  return {
    lecteur_modele: modele.email,
    deja_recu: deja[0].n,
    donnees: {
      essentiel: modele.donnees.essentiel ?? [],
      articles,
      decisions: modele.donnees.decisions,
      dossiers: modele.donnees.dossiers,
      recap: modele.donnees.recap,
    },
  };
}

/** Après l'envoi : le destinataire est ajouté aux articles du jour qu'il vient de recevoir (anti-répétition et suivi des envois). */
export async function confirmerReprise(tenantId: number, email: string, articles: Record<string, any>[]): Promise<number> {
  const e = email.trim().toLowerCase();
  const [{ d }] = (await debutJourParis()) as { d: string }[];
  const urls = articles.map((a) => a.url).filter(Boolean) as string[];
  const titres = articles.map((a) => String(a.titre));
  const r = (await sql()`UPDATE historique SET destinataires = array_append(destinataires, ${e})
    WHERE tenant_id = ${tenantId} AND date_envoi >= ${d}::timestamptz AND NOT (${e} = ANY(destinataires))
      AND (url = ANY(${urls}::text[]) OR titre = ANY(${titres}::text[])) RETURNING id`) as { id: number }[];
  return r.length;
}
