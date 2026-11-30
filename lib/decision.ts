/** Dossiers suivis et registre d'actions : la mémoire décisionnelle d'un client. */
import { sql } from "./db";
import { alias, vue } from "./themes";

export type Echeance = { date: string; libelle: string; source?: "console" };
export type Scenario = { cas: string; consequence: string };
export type StatutDossier = "ouvert" | "clos" | "propose" | "refuse";
export type Priorite = "haute" | "normale" | "basse";
export type Dossier = {
  id: number; nom: string; description: string | null; statut: StatutDossier; etat: string | null; echeances: Echeance[];
  created_at: string; updated_at: string; themes: string[]; nb_etapes?: number; derniere_etape?: string | null;
  enjeu: string | null; scenarios: Scenario[]; position: string | null; position_maj: string | null; priorite: Priorite; origine: string;
};
export type Etape = { id: number; dossier_id: number; date: string; texte: string; url: string | null };
export type Action = { id: number; titre: string; detail: string | null; responsable: string | null; echeance: string | null; enjeu: string | null; statut: "ouverte" | "faite" | "ecartee"; source_titre: string | null; source_url: string | null; dossier_id: number | null; dossier_nom?: string | null; created_at: string; updated_at: string };

const dateOk = (d: unknown) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
/** Date du jour à Paris (AAAA-MM-JJ). */
export const aujourdhui = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const PRIO = ["haute", "normale", "basse"] as const;
export const prioriteOk = (p: unknown): Priorite => (PRIO.includes(p as Priorite) ? (p as Priorite) : "normale");

export async function listeDossiers(tenantId: number, statut?: StatutDossier | StatutDossier[]): Promise<Dossier[]> {
  const st = statut ? (Array.isArray(statut) ? statut : [statut]) : null;
  return (await sql()`SELECT d.*, (SELECT count(*)::int FROM dossier_etapes e WHERE e.dossier_id = d.id) AS nb_etapes,
      (SELECT e.texte FROM dossier_etapes e WHERE e.dossier_id = d.id ORDER BY e.date DESC, e.id DESC LIMIT 1) AS derniere_etape
    FROM dossiers d WHERE d.tenant_id = ${tenantId} AND (${st}::text[] IS NULL OR d.statut = ANY(${st}::text[]))
    ORDER BY CASE d.statut WHEN 'propose' THEN 0 WHEN 'ouvert' THEN 1 WHEN 'clos' THEN 2 ELSE 3 END,
      CASE d.priorite WHEN 'haute' THEN 0 WHEN 'normale' THEN 1 ELSE 2 END, d.updated_at DESC`) as Dossier[];
}

export async function unDossier(tenantId: number, id: number): Promise<Dossier | null> {
  if (!Number.isFinite(id)) return null;
  const r = (await sql()`SELECT d.*, (SELECT count(*)::int FROM dossier_etapes e WHERE e.dossier_id = d.id) AS nb_etapes FROM dossiers d WHERE d.id = ${id} AND d.tenant_id = ${tenantId}`) as Dossier[];
  return r[0] ?? null;
}

export async function etapes(dossierId: number, limite = 30): Promise<Etape[]> {
  return (await sql()`SELECT id, dossier_id, to_char(date, 'YYYY-MM-DD') AS date, texte, url FROM dossier_etapes WHERE dossier_id = ${dossierId} ORDER BY date DESC, id DESC LIMIT ${limite}`) as Etape[];
}

const cleEch = (e: Echeance) => `${e.date}|${e.libelle.trim().toLowerCase()}`;
/**
 * Fusionne la liste d'échéances envoyée par Echo avec l'existant : Echo remplace les échéances à venir (après aujourd'hui),
 * mais les échéances passées (60 jours) restent pour savoir si leur issue est connue, et celles ajoutées dans la console ne sont jamais perdues.
 */
export function fusionEcheances(existantes: Echeance[], nouvelles: Echeance[], auj = aujourdhui()): Echeance[] {
  const limite = new Date(new Date(auj + "T12:00:00Z").getTime() - 60 * 864e5).toISOString().slice(0, 10);
  const garde = (existantes ?? []).filter((e) => dateOk(e.date) && (e.date <= auj ? e.date >= limite : e.source === "console"));
  const propres = nouvelles.filter((e) => dateOk(e.date) && e.libelle).map((e) => ({ date: e.date, libelle: e.libelle.slice(0, 200) }));
  const out = new Map<string, Echeance>();
  for (const e of [...garde, ...propres]) if (!out.has(cleEch(e))) out.set(cleEch(e), e);
  // Même date et libellé quasi identique déjà saisi dans la console : on garde la version console.
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type ResultatMaj = { id: number; cree: boolean; statut: StatutDossier; refuse?: boolean };

/**
 * Crée ou met à jour un dossier par son nom (insensible à la casse).
 * Un dossier créé par Echo arrive « proposé » : il ne devient suivi qu'une fois accepté dans la console.
 * Un dossier refusé n'est jamais recréé ni modifié par Echo.
 */
export async function majDossier(tenantId: number, inp: {
  nom: string; description?: string; etat?: string; etape?: { date?: string; texte: string; url?: string }; echeances?: Echeance[];
  statut?: "ouvert" | "clos"; themes_ids?: string[]; enjeu?: string; scenarios?: Scenario[]; origine?: "echo" | "console";
}): Promise<ResultatMaj> {
  const q = sql();
  const nom = inp.nom.trim().slice(0, 120);
  const origine = inp.origine ?? "console";
  const ex = (await q`SELECT id, statut, echeances FROM dossiers WHERE tenant_id = ${tenantId} AND lower(nom) = lower(${nom})`) as { id: number; statut: StatutDossier; echeances: Echeance[] }[];
  if (ex[0]?.statut === "refuse" && origine === "echo") return { id: ex[0].id, cree: false, statut: "refuse", refuse: true };
  let id: number, statut: StatutDossier, cree = false;
  if (ex.length) {
    id = ex[0].id; statut = ex[0].statut;
    await q`UPDATE dossiers SET description = COALESCE(${inp.description ?? null}, description), etat = COALESCE(${inp.etat ?? null}, etat), updated_at = now() WHERE id = ${id}`;
  } else {
    statut = origine === "echo" ? "propose" : "ouvert";
    const r = (await q`INSERT INTO dossiers (tenant_id, nom, description, etat, statut, origine) VALUES (${tenantId}, ${nom}, ${inp.description ?? null}, ${inp.etat ?? null}, ${statut}, ${origine})
      ON CONFLICT (tenant_id, lower(nom)) DO UPDATE SET updated_at = now() RETURNING id, statut`) as { id: number; statut: StatutDossier }[];
    id = r[0].id; statut = r[0].statut; cree = true;
  }
  // Echo peut clore un dossier suivi ; seul le client fait passer un dossier proposé en suivi.
  if (inp.statut && !(statut === "propose" && inp.statut === "ouvert") && statut !== "refuse") {
    await q`UPDATE dossiers SET statut = ${inp.statut}, updated_at = now() WHERE id = ${id}`;
    statut = inp.statut;
  }
  if (inp.enjeu?.trim()) await q`UPDATE dossiers SET enjeu = ${inp.enjeu.trim().slice(0, 500)} WHERE id = ${id}`;
  if (inp.scenarios?.length) {
    const sc = inp.scenarios.filter((x) => x.cas?.trim() && x.consequence?.trim()).slice(0, 4).map((x) => ({ cas: x.cas.trim().slice(0, 160), consequence: x.consequence.trim().slice(0, 300) }));
    if (sc.length) await q`UPDATE dossiers SET scenarios = ${JSON.stringify(sc)}::jsonb WHERE id = ${id}`;
  }
  // Les thèmes proposés par Claude ne remplacent jamais un choix déjà fait (dans la console ou à une édition précédente).
  if (inp.themes_ids?.length) await q`UPDATE dossiers SET themes = ${inp.themes_ids}::text[] WHERE id = ${id} AND cardinality(themes) = 0`;
  if (inp.echeances) {
    const ech = fusionEcheances(ex[0]?.echeances ?? [], inp.echeances);
    await q`UPDATE dossiers SET echeances = ${JSON.stringify(ech)}::jsonb, updated_at = now() WHERE id = ${id}`;
  }
  if (inp.etape?.texte) {
    // Pas deux fois la même étape le même jour.
    const d = dateOk(inp.etape.date) ?? aujourdhui();
    const doublon = (await q`SELECT 1 FROM dossier_etapes WHERE dossier_id = ${id} AND date = ${d}::date AND lower(texte) = lower(${inp.etape.texte})`) as unknown[];
    if (!doublon.length) await q`INSERT INTO dossier_etapes (dossier_id, date, texte, url) VALUES (${id}, ${d}::date, ${inp.etape.texte.slice(0, 600)}, ${inp.etape.url ?? null})`;
    await q`UPDATE dossiers SET updated_at = now() WHERE id = ${id}`;
  }
  return { id, cree, statut };
}

/** Modifications faites dans la console (seuls les champs fournis changent). */
export async function modifierDossier(tenantId: number, id: number, f: { nom?: string; description?: string | null; priorite?: Priorite; position?: string | null; themes?: string[]; statut?: StatutDossier }) {
  const q = sql();
  if (f.nom?.trim()) {
    const pris = (await q`SELECT 1 FROM dossiers WHERE tenant_id = ${tenantId} AND lower(nom) = lower(${f.nom.trim()}) AND id <> ${id}`) as unknown[];
    if (pris.length) return { ok: false as const, erreur: "Un autre dossier porte déjà ce nom." };
    await q`UPDATE dossiers SET nom = ${f.nom.trim().slice(0, 120)} WHERE id = ${id} AND tenant_id = ${tenantId}`;
  }
  if (f.description !== undefined) await q`UPDATE dossiers SET description = ${f.description?.trim() ? f.description.trim().slice(0, 600) : null} WHERE id = ${id} AND tenant_id = ${tenantId}`;
  if (f.priorite) await q`UPDATE dossiers SET priorite = ${prioriteOk(f.priorite)} WHERE id = ${id} AND tenant_id = ${tenantId}`;
  if (f.position !== undefined) await q`UPDATE dossiers SET position = ${f.position?.trim() ? f.position.trim().slice(0, 800) : null}, position_maj = now() WHERE id = ${id} AND tenant_id = ${tenantId}`;
  if (f.themes) await q`UPDATE dossiers SET themes = ${f.themes.slice(0, 20)}::text[] WHERE id = ${id} AND tenant_id = ${tenantId}`;
  if (f.statut) await q`UPDATE dossiers SET statut = ${f.statut} WHERE id = ${id} AND tenant_id = ${tenantId}`;
  await q`UPDATE dossiers SET updated_at = now() WHERE id = ${id} AND tenant_id = ${tenantId}`;
  return { ok: true as const };
}

/** Échéances saisies dans la console : ajout et suppression (Echo ne les efface jamais). */
export async function ajouterEcheance(tenantId: number, id: number, e: Echeance) {
  if (!dateOk(e.date) || !e.libelle.trim()) return;
  const r = (await sql()`SELECT echeances FROM dossiers WHERE id = ${id} AND tenant_id = ${tenantId}`) as { echeances: Echeance[] }[];
  if (!r.length) return;
  const n: Echeance = { date: e.date, libelle: e.libelle.trim().slice(0, 200), source: "console" };
  const liste = [...(r[0].echeances ?? []).filter((x) => cleEch(x) !== cleEch(n)), n].sort((a, b) => a.date.localeCompare(b.date));
  await sql()`UPDATE dossiers SET echeances = ${JSON.stringify(liste)}::jsonb, updated_at = now() WHERE id = ${id} AND tenant_id = ${tenantId}`;
}
export async function retirerEcheance(tenantId: number, id: number, cle: string) {
  const r = (await sql()`SELECT echeances FROM dossiers WHERE id = ${id} AND tenant_id = ${tenantId}`) as { echeances: Echeance[] }[];
  if (!r.length) return;
  const liste = (r[0].echeances ?? []).filter((x) => cleEch(x) !== cle);
  await sql()`UPDATE dossiers SET echeances = ${JSON.stringify(liste)}::jsonb, updated_at = now() WHERE id = ${id} AND tenant_id = ${tenantId}`;
}
export const cleEcheance = cleEch;

export type PointAgenda = { date: string; libelle: string; dossier: string; dossier_id: number; priorite: Priorite; attente: boolean };

/**
 * Agenda des dossiers suivis : échéances des `jours` prochains jours, et échéances passées depuis moins de 3 jours
 * dont l'issue n'est pas encore connue (aucune étape datée de ce jour ou après).
 */
export async function agenda(tenantId: number, jours = 7, auj = aujourdhui()): Promise<PointAgenda[]> {
  const rows = (await sql()`SELECT e->>'date' AS date, e->>'libelle' AS libelle, d.nom AS dossier, d.id::int AS dossier_id, d.priorite,
      ((e->>'date')::date < ${auj}::date) AS attente
    FROM dossiers d, jsonb_array_elements(d.echeances) e
    WHERE d.tenant_id = ${tenantId} AND d.statut = 'ouvert' AND (e->>'date') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      AND (e->>'date')::date BETWEEN ${auj}::date - 3 AND ${auj}::date + ${jours}::int
      AND ((e->>'date')::date >= ${auj}::date
        OR NOT EXISTS (SELECT 1 FROM dossier_etapes s WHERE s.dossier_id = d.id AND s.date >= (e->>'date')::date))
    ORDER BY (e->>'date')::date, CASE d.priorite WHEN 'haute' THEN 0 WHEN 'normale' THEN 1 ELSE 2 END`) as PointAgenda[];
  return rows;
}

/** Libellé court d'une date d'agenda : « Aujourd'hui », « Demain », « jeudi 3 déc. ». */
export function quand(date: string, auj = aujourdhui()): string {
  const j = Math.round((new Date(date + "T12:00:00Z").getTime() - new Date(auj + "T12:00:00Z").getTime()) / 864e5);
  if (j === 0) return "Aujourd'hui";
  if (j === 1) return "Demain";
  if (j === -1) return "Hier";
  const l = new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "short" });
  return l.charAt(0).toUpperCase() + l.slice(1);
}

export async function nbProposes(tenantId: number): Promise<number> {
  const r = (await sql()`SELECT count(*)::int AS n FROM dossiers WHERE tenant_id = ${tenantId} AND statut = 'propose'`) as { n: number }[];
  return r[0]?.n ?? 0;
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
