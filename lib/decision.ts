/** Dossiers suivis et registre d'actions : la mémoire décisionnelle d'un client. */
import { sql } from "./db";
import { alias, vue } from "./themes";

export type Echeance = { date: string; libelle: string };
export type Dossier = { id: number; nom: string; description: string | null; statut: "ouvert" | "clos"; etat: string | null; echeances: Echeance[]; created_at: string; updated_at: string; themes: string[]; nb_etapes?: number; derniere_etape?: string | null };
export type Etape = { id: number; dossier_id: number; date: string; texte: string; url: string | null };
export type Action = { id: number; titre: string; detail: string | null; responsable: string | null; echeance: string | null; enjeu: string | null; statut: "ouverte" | "faite" | "ecartee"; source_titre: string | null; source_url: string | null; dossier_id: number | null; dossier_nom?: string | null; created_at: string; updated_at: string };

const dateOk = (d: unknown) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

export async function listeDossiers(tenantId: number, statut?: "ouvert" | "clos"): Promise<Dossier[]> {
  return (await sql()`SELECT d.*, (SELECT count(*)::int FROM dossier_etapes e WHERE e.dossier_id = d.id) AS nb_etapes,
      (SELECT e.texte FROM dossier_etapes e WHERE e.dossier_id = d.id ORDER BY e.date DESC, e.id DESC LIMIT 1) AS derniere_etape
    FROM dossiers d WHERE d.tenant_id = ${tenantId} AND (${statut ?? null}::text IS NULL OR d.statut = ${statut ?? null})
    ORDER BY d.statut, d.updated_at DESC`) as Dossier[];
}

export async function etapes(dossierId: number, limite = 30): Promise<Etape[]> {
  return (await sql()`SELECT id, dossier_id, to_char(date, 'YYYY-MM-DD') AS date, texte, url FROM dossier_etapes WHERE dossier_id = ${dossierId} ORDER BY date DESC, id DESC LIMIT ${limite}`) as Etape[];
}

/** Crée ou met à jour un dossier par son nom (insensible à la casse). */
export async function majDossier(tenantId: number, inp: { nom: string; description?: string; etat?: string; etape?: { date?: string; texte: string; url?: string }; echeances?: Echeance[]; statut?: "ouvert" | "clos"; themes_ids?: string[] }) {
  const q = sql();
  const nom = inp.nom.trim().slice(0, 120);
  const rows = (await q`INSERT INTO dossiers (tenant_id, nom, description, etat)
    VALUES (${tenantId}, ${nom}, ${inp.description ?? null}, ${inp.etat ?? null})
    ON CONFLICT (tenant_id, lower(nom)) DO UPDATE SET
      description = COALESCE(EXCLUDED.description, dossiers.description),
      etat = COALESCE(EXCLUDED.etat, dossiers.etat),
      updated_at = now()
    RETURNING id`) as { id: number }[];
  const id = rows[0].id;
  if (inp.statut) await q`UPDATE dossiers SET statut = ${inp.statut}, updated_at = now() WHERE id = ${id}`;
  // Les thèmes proposés par Claude ne remplacent jamais un choix déjà fait (dans la console ou à une édition précédente).
  if (inp.themes_ids?.length) await q`UPDATE dossiers SET themes = ${inp.themes_ids}::text[] WHERE id = ${id} AND cardinality(themes) = 0`;
  if (inp.echeances) {
    const ech = inp.echeances.filter((e) => dateOk(e.date) && e.libelle).map((e) => ({ date: e.date, libelle: e.libelle.slice(0, 200) })).sort((a, b) => a.date.localeCompare(b.date));
    await q`UPDATE dossiers SET echeances = ${JSON.stringify(ech)}::jsonb, updated_at = now() WHERE id = ${id}`;
  }
  if (inp.etape?.texte) {
    // Pas deux fois la même étape le même jour.
    const d = dateOk(inp.etape.date) ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    const doublon = (await q`SELECT 1 FROM dossier_etapes WHERE dossier_id = ${id} AND date = ${d}::date AND lower(texte) = lower(${inp.etape.texte})`) as unknown[];
    if (!doublon.length) await q`INSERT INTO dossier_etapes (dossier_id, date, texte, url) VALUES (${id}, ${d}::date, ${inp.etape.texte.slice(0, 600)}, ${inp.etape.url ?? null})`;
    await q`UPDATE dossiers SET updated_at = now() WHERE id = ${id}`;
  }
  return id;
}

export async function listeActions(tenantId: number, statut?: Action["statut"], limite = 100): Promise<Action[]> {
  return (await sql()`SELECT a.*, to_char(a.echeance, 'YYYY-MM-DD') AS echeance, d.nom AS dossier_nom FROM actions a LEFT JOIN dossiers d ON d.id = a.dossier_id
    WHERE a.tenant_id = ${tenantId} AND (${statut ?? null}::text IS NULL OR a.statut = ${statut ?? null})
    ORDER BY CASE a.statut WHEN 'ouverte' THEN 0 ELSE 1 END, a.echeance NULLS LAST, a.created_at DESC LIMIT ${limite}`) as Action[];
}

/** Ajoute des actions proposées par une édition, en ignorant les doublons (même titre, encore ouverte). */
/** Une recommandation n'est pas reproposée pendant ce nombre de jours ; ensuite elle est considérée comme close, sans suivi manuel. */
export const RAPPEL = 14;

export async function recommandationsRecentes(tenantId: number): Promise<{ titre: string; responsable: string | null; echeance: string | null; enjeu: string | null; source_titre: string | null; proposee_le: string }[]> {
  return (await sql()`SELECT titre, responsable, echeance::text AS echeance, enjeu, source_titre, created_at::date::text AS proposee_le FROM actions
    WHERE tenant_id = ${tenantId} AND created_at > now() - make_interval(days => ${RAPPEL}) ORDER BY created_at DESC LIMIT 40`) as never;
}

export async function ajouterActions(tenantId: number, actions: { titre: string; detail?: string; responsable?: string; echeance?: string; enjeu?: string; source_titre?: string; source_url?: string; dossier?: string }[]) {
  const q = sql();
  const ids: number[] = [];
  let ignorees = 0;
  for (const a of actions) {
    const titre = a.titre.trim().slice(0, 200);
    if (!titre) continue;
    const dup = (await q`SELECT id FROM actions WHERE tenant_id = ${tenantId} AND created_at > now() - make_interval(days => ${RAPPEL}) AND lower(titre) = lower(${titre})`) as { id: number }[];
    if (dup.length) { ignorees++; continue; }
    let dossierId: number | null = null;
    if (a.dossier) {
      const d = (await q`SELECT id FROM dossiers WHERE tenant_id = ${tenantId} AND lower(nom) = lower(${a.dossier.trim()})`) as { id: number }[];
      dossierId = d[0]?.id ?? null;
    }
    const r = (await q`INSERT INTO actions (tenant_id, titre, detail, responsable, echeance, enjeu, source_titre, source_url, dossier_id)
      VALUES (${tenantId}, ${titre}, ${a.detail?.slice(0, 1000) ?? null}, ${a.responsable?.slice(0, 80) ?? null}, ${dateOk(a.echeance)}, ${a.enjeu?.slice(0, 300) ?? null}, ${a.source_titre?.slice(0, 300) ?? null}, ${a.source_url ?? null}, ${dossierId})
      RETURNING id`) as { id: number }[];
    ids.push(r[0].id);
  }
  return { ajoutees: ids.length, ignorees };
}

export async function changerStatutAction(tenantId: number, id: number, statut: Action["statut"]) {
  await sql()`UPDATE actions SET statut = ${statut}, updated_at = now() WHERE id = ${id} AND tenant_id = ${tenantId}`;
}

/** Compteur de valeur pour le tableau de bord. */
export async function valeur(tenantId: number) {
  const q = sql();
  const [sig, act, dos] = await Promise.all([
    q`SELECT count(*) FILTER (WHERE confirmations >= 2)::int AS confirmes, count(*) FILTER (WHERE proximite IS NOT NULL)::int AS proches
      FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`,
    q`SELECT (SELECT coalesce(sum(articles_collectes), 0)::int FROM executions WHERE tenant_id = ${tenantId} AND mode = 'reel' AND created_at > now() - interval '30 days') AS lus,
      (SELECT count(*)::int FROM tendances WHERE tenant_id = ${tenantId} AND detecte_le > now() - interval '30 days') AS tendances,
      (SELECT count(*)::int FROM actions WHERE tenant_id = ${tenantId} AND created_at > now() - interval '30 days') AS recommandations`,
    q`SELECT count(*) FILTER (WHERE statut = 'ouvert')::int AS ouverts,
      (SELECT count(*)::int FROM dossiers d, jsonb_array_elements(d.echeances) e WHERE d.tenant_id = ${tenantId} AND d.statut = 'ouvert' AND (e->>'date')::date BETWEEN current_date AND current_date + 14) AS echeances_15j
      FROM dossiers WHERE tenant_id = ${tenantId}`,
  ]) as [any[], any[], any[]];
  return { signaux_confirmes: sig[0]?.confirmes ?? 0, signaux_proches: sig[0]?.proches ?? 0, articles_lus: act[0]?.lus ?? 0, tendances: act[0]?.tendances ?? 0, recommandations: act[0]?.recommandations ?? 0, dossiers_ouverts: dos[0]?.ouverts ?? 0, echeances_15j: dos[0]?.echeances_15j ?? 0 };
}

/** Prochaines échéances tous dossiers confondus. */
export async function prochainesEcheances(tenantId: number, jours = 30): Promise<(Echeance & { dossier: string; dossier_id: number })[]> {
  return (await sql()`SELECT e->>'date' AS date, e->>'libelle' AS libelle, d.nom AS dossier, d.id AS dossier_id
    FROM dossiers d, jsonb_array_elements(d.echeances) e
    WHERE d.tenant_id = ${tenantId} AND d.statut = 'ouvert' AND (e->>'date')::date BETWEEN current_date - 1 AND current_date + ${jours}::int
    ORDER BY 1`) as (Echeance & { dossier: string; dossier_id: number })[];
}

/**
 * Thèmes de chaque dossier (noms actuels) : ceux choisis dans la console ou par Claude ;
 * à défaut, le thème de la majorité de ses articles. Un dossier sans thème connu concerne tous les lecteurs.
 */
export async function themesDossiers(tenantId: number, cfg: Record<string, any>): Promise<Map<number, { noms: string[]; choisis: boolean }>> {
  const th = vue(cfg).themes;
  const a = alias(cfg);
  const [ds, liens] = await Promise.all([
    sql()`SELECT id, themes FROM dossiers WHERE tenant_id = ${tenantId}`,
    sql()`SELECT h.dossier_id, h.theme, count(*)::int AS n FROM historique h JOIN dossiers d ON d.id = h.dossier_id WHERE d.tenant_id = ${tenantId} AND h.theme IS NOT NULL GROUP BY 1, 2`,
  ]) as [{ id: number; themes: string[] }[], { dossier_id: number; theme: string; n: number }[]];
  const out = new Map<number, { noms: string[]; choisis: boolean }>();
  for (const d of ds) {
    const choisis = (d.themes ?? []).map((id) => th.find((t) => t.id === id)?.nom).filter(Boolean) as string[];
    if (choisis.length) { out.set(Number(d.id), { noms: choisis, choisis: true }); continue; }
    const c = new Map<string, number>();
    for (const l of liens.filter((x) => Number(x.dossier_id) === Number(d.id))) { const n = a(l.theme); if (th.some((t) => t.nom === n)) c.set(n, (c.get(n) ?? 0) + l.n); }
    const top = [...c.entries()].sort((x, y) => y[1] - x[1])[0];
    out.set(Number(d.id), { noms: top ? [top[0]] : [], choisis: false });
  }
  return out;
}
