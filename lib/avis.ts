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
  articles: { titre: string; url?: string; theme?: string }[],
) {
  const q = sql();
  const base = publicBase();
  const out = [];
  for (const a of articles) {
    const id = randomToken(12);
    await q`INSERT INTO avis_liens (id, tenant_id, email, titre, url, theme, mode)
      VALUES (${id}, ${tenantId}, ${email.toLowerCase()}, ${a.titre.slice(0, 400)}, ${a.url ?? null}, ${a.theme ?? null}, ${mode})`;
    out.push({ titre: a.titre, utile: `${base}/a/${id}/utile`, hors_sujet: `${base}/a/${id}/hors-sujet` });
  }
  return out;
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
  return (await sql()`SELECT a.valeur, a.updated_at, l.titre, l.url, l.theme, l.email, l.mode
    FROM avis a JOIN avis_liens l ON l.id = a.lien_id
    WHERE a.tenant_id = ${tenantId} AND a.updated_at > now() - make_interval(days => ${jours})
    ORDER BY a.updated_at DESC LIMIT ${limite}`) as Record<string, string>[];
}
