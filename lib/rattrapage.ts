import { sql } from "./db";
import type { Cfg } from "./config";
import { themesDe } from "./reprise";
import { choisirRattrapage, cleArchive, dateLisible, groupeEssentiel, joursManques, lecteursDuJour, precedentEnvoi, prochainJour, recapAujourdhui, estPerso, jourDe, type LigneArchive } from "./planning";

/**
 * Planning par destinataire, côté base : qui est servi aujourd'hui, et ce que chaque lecteur non quotidien doit rattraper.
 * Le rattrapage est préparé ici, sans IA : articles déjà analysés et archivés les jours où le lecteur n'était pas servi
 * (y compris ceux « en réserve », archivés sans destinataire). Claude n'en reçoit qu'une liste compacte et ne renvoie que
 * leurs identifiants : les textes restent sur le serveur.
 */

const email = (d: Cfg) => String(d.email ?? "").trim().toLowerCase();
const PLAFOND = 12;

export type ArticleRattrapage = { id: number; jour: string; theme: string | null; titre: string; resume: string | null; pour_entreprise: string | null; impact_type: string | null; impact_niveau: string | null; score: number | null };

export type PlanDuJour = {
  date: string;
  servis: (Cfg & { recap_aujourdhui: boolean; groupe_essentiel: string; rattrapage?: { depuis: string; ids: number[] } })[];
  nonServis: { nom: string; email: string; prochain_envoi: string | null }[];
  articles: ArticleRattrapage[];
  auMoinsUnPerso: boolean;
};

/** Le plan de l'édition du jour : lecteurs servis (avec leur rattrapage), lecteurs non servis, articles à rattraper. */
export async function planDuJour(tenantId: number, cfg: Cfg, iso: string): Promise<PlanDuJour> {
  const { servis, nonServis } = lecteursDuJour(cfg, iso);
  const auMoinsUnPerso = ((cfg?.destinataires ?? []) as Cfg[]).some((d) => d?.actif !== false && estPerso(d));
  // Tant que tous les lecteurs suivent le planning général, rien ne change : pas de rattrapage.
  const manques = new Map(servis.map((d) => [email(d), auMoinsUnPerso ? joursManques(cfg, d, iso) : []]));
  const debut = [...manques.values()].flat().sort()[0];
  const max = Math.max(1, Number(cfg?.analyse?.max_articles_rattrapage) || PLAFOND);
  let lignes: (LigneArchive & ArticleRattrapage)[] = [];
  if (debut) {
    lignes = (await sql()`SELECT id::int AS id, to_char(date_envoi AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour, theme, titre, url, score, impact_type, impact_niveau, resume, pour_entreprise, destinataires
      FROM historique WHERE tenant_id = ${tenantId} AND (date_envoi AT TIME ZONE 'Europe/Paris')::date >= ${debut}::date
        AND (date_envoi AT TIME ZONE 'Europe/Paris')::date < ${iso}::date ORDER BY id LIMIT 2000`) as (LigneArchive & ArticleRattrapage)[];
  }
  const retenus = new Set<number>();
  const out = servis.map((d) => {
    const m = manques.get(email(d)) ?? [];
    const depuis = m.length ? precedentEnvoi(cfg, d, iso) ?? m[0] : null;
    const ids = m.length && lignes.length ? choisirRattrapage(lignes, { email: email(d), manques: m, themes: themesDe(cfg, email(d)), format: String(d.format ?? ""), max }) : [];
    ids.forEach((i) => retenus.add(i));
    return { ...d, recap_aujourdhui: recapAujourdhui(cfg, d, iso), groupe_essentiel: groupeEssentiel(d, ids.length ? depuis : null), ...(ids.length && depuis ? { rattrapage: { depuis, ids } } : {}) };
  });
  return {
    date: iso,
    servis: out,
    nonServis: nonServis.map((d) => ({ nom: String(d.nom ?? ""), email: email(d), prochain_envoi: (() => { const p = prochainJour(cfg, d, iso); return p ? dateLisible(p) : null; })() })),
    articles: lignes.filter((r) => retenus.has(r.id)).map((r) => ({ id: r.id, jour: r.jour, theme: r.theme, titre: r.titre, resume: r.resume, pour_entreprise: r.pour_entreprise, impact_type: r.impact_type, impact_niveau: r.impact_niveau, score: r.score })),
    auMoinsUnPerso,
  };
}

/** Articles de l'archive à remettre dans le mail d'un lecteur (rattrapage), dans l'ordre demandé. */
export async function articlesArchives(tenantId: number, ids: number[]) {
  if (!ids.length) return [];
  const rows = (await sql()`SELECT h.id::int AS id, to_char(h.date_envoi AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour, h.theme, h.titre, h.url, h.source, h.score, h.impact_type, h.impact_niveau,
      h.resume, h.pour_entreprise, h.confirmations, h.proximite, d.nom AS dossier
    FROM historique h LEFT JOIN dossiers d ON d.id = h.dossier_id
    WHERE h.tenant_id = ${tenantId} AND h.id = ANY(${ids}::bigint[]) AND h.date_envoi > now() - interval '30 days'`) as Record<string, any>[];
  return ids.map((i) => rows.find((r) => r.id === i)).filter(Boolean) as Record<string, any>[];
}

/** Après l'envoi : les lecteurs sont inscrits sur les articles rattrapés (toutes les lignes d'archive du même article). */
export async function confirmerRattrapage(tenantId: number, emails: string[], ids: number[]): Promise<number> {
  if (!ids.length || !emails.length) return 0;
  const base = (await sql()`SELECT url, titre FROM historique WHERE tenant_id = ${tenantId} AND id = ANY(${ids}::bigint[])`) as { url: string | null; titre: string }[];
  const cles = new Set(base.map(cleArchive));
  const voisins = (await sql()`SELECT id::int AS id, url, titre FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`) as { id: number; url: string | null; titre: string }[];
  const cibles = voisins.filter((r) => cles.has(cleArchive(r))).map((r) => r.id);
  let n = 0;
  for (const e of emails.map((x) => x.trim().toLowerCase())) {
    const r = (await sql()`UPDATE historique SET destinataires = array_append(coalesce(destinataires, '{}'), ${e})
      WHERE tenant_id = ${tenantId} AND id = ANY(${cibles}::bigint[]) AND NOT (${e} = ANY(coalesce(destinataires, '{}'))) RETURNING id`) as unknown[];
    n += r.length;
  }
  return n;
}

/** Mention de période d'un mail avec rattrapage : « Depuis le vendredi 4 décembre ». */
export function periodeLecteur(cfg: Cfg, d: Cfg, iso: string): string | null {
  const p = precedentEnvoi(cfg, d, iso);
  return p && joursManques(cfg, d, iso).length ? `Depuis le ${dateLisible(p)}` : null;
}

export { jourDe };
