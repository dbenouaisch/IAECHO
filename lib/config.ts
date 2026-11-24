import { ensureSchema, sql } from "./db";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Cfg = Record<string, any>;
export type Version = { id: number; version: number; statut: string; note: string | null; created_at: string; data: Cfg };

export async function tenantBySlug(slug: string) {
  await ensureSchema();
  const rows = (await sql()`SELECT id, slug, nom, actif FROM tenants WHERE slug = ${slug}`) as {
    id: number; slug: string; nom: string; actif: boolean;
  }[];
  return rows[0] ?? null;
}

export async function listVersions(tid: number) {
  return (await sql()`SELECT id, version, statut, note, created_at FROM configs
    WHERE tenant_id = ${tid} ORDER BY version DESC LIMIT 30`) as Omit<Version, "data">[];
}

export async function published(tid: number): Promise<Version | null> {
  const rows = (await sql()`SELECT id, version, statut, note, created_at, data FROM configs
    WHERE tenant_id = ${tid} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as Version[];
  return rows[0] ?? null;
}

/** Brouillon plus récent que la version publiée, s'il existe. */
export async function draft(tid: number): Promise<Version | null> {
  const rows = (await sql()`SELECT id, version, statut, note, created_at, data FROM configs c
    WHERE tenant_id = ${tid} AND statut = 'brouillon'
      AND version > COALESCE((SELECT MAX(version) FROM configs WHERE tenant_id = ${tid} AND statut = 'publie'), 0)
    ORDER BY version DESC LIMIT 1`) as Version[];
  return rows[0] ?? null;
}

/** Copie de travail : le brouillon s'il existe, sinon la version publiée. */
export async function working(tid: number): Promise<{ v: Version | null; isDraft: boolean }> {
  const d = await draft(tid);
  if (d) return { v: d, isDraft: true };
  return { v: await published(tid), isDraft: false };
}

export async function saveWorking(tid: number, data: Cfg, note: string) {
  const q = sql();
  const d = await draft(tid);
  if (d) {
    await q`UPDATE configs SET data = ${JSON.stringify(data)}::jsonb, note = ${note}, created_at = now() WHERE id = ${d.id}`;
    return d.version;
  }
  const last = (await q`SELECT COALESCE(MAX(version), 0) AS v FROM configs WHERE tenant_id = ${tid}`) as { v: number }[];
  const version = Number(last[0].v) + 1;
  await q`INSERT INTO configs (tenant_id, version, statut, data, note)
    VALUES (${tid}, ${version}, 'brouillon', ${JSON.stringify(data)}::jsonb, ${note})`;
  return version;
}

export async function publishDraft(tid: number) {
  const d = await draft(tid);
  if (!d) return null;
  const q = sql();
  await q`UPDATE configs SET statut = 'archive' WHERE tenant_id = ${tid} AND statut = 'publie'`;
  await q`UPDATE configs SET statut = 'publie', created_at = now() WHERE id = ${d.id}`;
  return d.version;
}

export async function discardDraft(tid: number) {
  const d = await draft(tid);
  if (d) await sql()`DELETE FROM configs WHERE id = ${d.id}`;
}

export async function restoreVersion(tid: number, version: number) {
  const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tid} AND version = ${version}`) as { data: Cfg }[];
  if (!rows.length) return null;
  return saveWorking(tid, rows[0].data, `Restauration de la version ${version}`);
}

export async function historique(tid: number, jours = 30) {
  return (await sql()`SELECT h.id, h.date_envoi, h.theme, h.titre, h.url, h.source, h.score, h.impact_type, h.impact_niveau, a.valeur AS avis
    FROM historique h
    LEFT JOIN avis a ON a.lien_id = 'console-' || h.id::text
    WHERE h.tenant_id = ${tid} AND h.date_envoi > now() - make_interval(days => ${jours})
    ORDER BY h.date_envoi DESC LIMIT 300`) as Record<string, string | number | null>[];
}

export async function executions(tid: number, n = 30) {
  return (await sql()`SELECT id, created_at, mode, statut, articles_collectes, articles_retenus, mails_envoyes,
      duree_secondes, resume, erreur, details
    FROM executions WHERE tenant_id = ${tid} ORDER BY created_at DESC LIMIT ${n}`) as Cfg[];
}

/** Configuration de départ d'un nouveau client : neutre, à compléter dans la console. */
export function configParDefaut(nom: string, site = ""): Cfg {
  return {
    schema_version: 1,
    entreprise: { nom, site, secteur: "", langue: "fr", pays: "FR", implantations: [], concurrents: [], partenaires: [], chiffres_cles: [], projets: [], fournisseurs: [], calendrier: [] },
    identite: { nom_agent: "Echo", sous_titre: "Veille marché", objet: "{nom_agent} | Veille {entreprise} du {date}",
      couleur_accent: "#C24E00", couleur_bandeau: "#30395C", couleur_texte: "#3B495B", couleur_titre: "#212121",
      police_titres: "Arial", police_texte: "Arial", url_logo: "" },
    planning: { actif: true, jours: ["lun", "mar", "mer", "jeu", "ven"], heure: "08:00", fuseau: "Europe/Paris", jour_recap: "ven", envoyer_si_vide: false },
    collecte: { fraicheur_heures: 30, fraicheur_lundi_heures: 78, articles_par_theme: 10, recherche_web: true, recherches_web_max: 30 },
    analyse: { score_min: 3, max_articles: 15, essentiel_du_jour: true, anti_repetition_jours: 3, anti_repetition_recap_jours: 7 },
    alertes: { email: "" },
    // Trois thèmes reliés au dossier d'entreprise : ils se remplissent dès que les listes sont saisies, sans rien retaper.
    themes: [
      { id: "t_concurrents", nom: "Concurrents", actif: true, priorite: "haute", anciens_noms: [], recherches: [{ id: "r_concurrents", nom: "Concurrents du dossier", actif: true, priorite: "haute", auto: "concurrents", mots_cles: [], precision: [], exclure: [] }] },
      { id: "t_fournisseurs", nom: "Fournisseurs et marques", actif: true, priorite: "normale", anciens_noms: [], recherches: [{ id: "r_fournisseurs", nom: "Fournisseurs du dossier", actif: true, priorite: "normale", auto: "fournisseurs", mots_cles: [], precision: [], exclure: [] }] },
      { id: "t_partenaires", nom: "Partenaires", actif: true, priorite: "normale", anciens_noms: [], recherches: [{ id: "r_partenaires", nom: "Partenaires du dossier", actif: true, priorite: "normale", auto: "partenaires", mots_cles: [], precision: [], exclure: [] }] },
    ],
    sources: [],
    destinataires: [],
    consignes: {
      contexte_entreprise: `${nom} : [décrire l'activité, les clients, l'offre et qui lit la veille]. Implantations : {implantations}. Fournisseurs et marques : {fournisseurs}. Partenaires : {partenaires}. Concurrents suivis : {concurrents}.`,
      criteres_pertinence: "Garder ce qui peut changer une décision des dirigeants, en particulier tout mouvement d'un concurrent, d'un fournisseur ou d'un partenaire du dossier d'entreprise. Écarter les communiqués sans information nouvelle et les doublons.",
      recherche_web: "Recherche les actualités publiées sur la période {periode} utiles aux dirigeants. Fais des recherches courtes et précises, une par sujet. Priorités : 1) concurrents : {concurrents} ; 2) fournisseurs et marques : {fournisseurs} ; 3) partenaires : {partenaires}. Ne garde que des articles datés de la période. Thèmes suivis : {thème}.",
      essentiel_du_jour: "3 à 5 points, 25 mots au plus par point, du plus important au moins important.",
      recap_semaine: "Le vendredi : 2 à 4 tendances de la semaine et les échéances datées à venir.",
    },
  };
}
