import { sql } from "@/lib/db";
import { type Cfg, published, draft, saveWorking } from "@/lib/config";

/**
 * Sauvegarde complète d'un client, sans aucun secret (ni jeton, ni mot de passe, ni jeton de déclenchement).
 * Le fichier suffit à remettre un client en service sur une installation neuve.
 */
export const FORMAT = "echo-sauvegarde";
export const VERSION_FORMAT = 1;

export type Sauvegarde = {
  format: string; version_format: number; exporte_le: string;
  client: { slug: string; nom: string };
  configuration: { publiee: { version: number; data: Cfg } | null; brouillon: { version: number; data: Cfg } | null; versions: { version: number; statut: string; note: string | null; created_at: string; data: Cfg }[] };
  historique: Record<string, unknown>[]; executions: Record<string, unknown>[];
  dossiers: Record<string, unknown>[]; actions: Record<string, unknown>[];
  avis: Record<string, unknown>[];
  collecte?: Record<string, unknown>[]; tendances?: Record<string, unknown>[];
  lectures?: Record<string, unknown>[]; sources_apprises?: Record<string, unknown>[];
};

export async function exporter(t: { id: number; slug: string; nom: string }): Promise<Sauvegarde> {
  const q = sql();
  const [pub, br, versions, historique, executions, dossiers, etapes, actions, avis, collecte, tendances, lectures, sources_apprises] = await Promise.all([
    published(t.id), draft(t.id),
    q`SELECT version, statut, note, created_at, data FROM configs WHERE tenant_id = ${t.id} ORDER BY version`,
    q`SELECT date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, resume, destinataires, sources, confirmations, proximite
        FROM historique WHERE tenant_id = ${t.id} ORDER BY date_envoi`,
    q`SELECT created_at, mode, statut, articles_collectes, articles_retenus, mails_envoyes, duree_secondes, resume, erreur, details
        FROM executions WHERE tenant_id = ${t.id} ORDER BY created_at`,
    q`SELECT id, nom, description, statut, etat, echeances, created_at, updated_at FROM dossiers WHERE tenant_id = ${t.id} ORDER BY id`,
    q`SELECT e.dossier_id, e.date, e.texte, e.url FROM dossier_etapes e JOIN dossiers d ON d.id = e.dossier_id WHERE d.tenant_id = ${t.id} ORDER BY e.date`,
    q`SELECT a.titre, a.detail, a.responsable, a.echeance, a.enjeu, a.statut, a.source_titre, a.source_url, d.nom AS dossier, a.created_at
        FROM actions a LEFT JOIN dossiers d ON d.id = a.dossier_id WHERE a.tenant_id = ${t.id} ORDER BY a.created_at`,
    q`SELECT l.id, l.email, l.titre, l.url, l.theme, l.mode, l.created_at, a.valeur, a.updated_at
        FROM avis a JOIN avis_liens l ON l.id = a.lien_id WHERE a.tenant_id = ${t.id} ORDER BY a.updated_at`,
    q`SELECT cle, date, titre, url, source, extrait, origine, sujets, created_at FROM collecte WHERE tenant_id = ${t.id} ORDER BY date`,
    q`SELECT type, nom, recents, habituel::float AS habituel, sources, villes, articles, commentaire AS analyse, detecte_le, emis_le FROM tendances WHERE tenant_id = ${t.id} ORDER BY detecte_le`,
    q`SELECT l.id, l.email, l.titre, l.url, l.theme, l.source, l.score, l.origine, l.mode, l.created_at,
        (SELECT json_agg(json_build_object('created_at', x.created_at, 'suspect', x.suspect)) FROM lectures x WHERE x.lien_id = l.id) AS clics
      FROM avis_liens l WHERE l.tenant_id = ${t.id} AND EXISTS (SELECT 1 FROM lectures x WHERE x.lien_id = l.id) ORDER BY l.created_at`,
    q`SELECT domaine, url, statut, articles, raison, decouverte_le, verifie_le FROM sources_apprises WHERE tenant_id = ${t.id}`,
  ]) as [Awaited<ReturnType<typeof published>>, Awaited<ReturnType<typeof draft>>, ...Record<string, unknown>[][]];
  const parDossier = new Map<string, Record<string, unknown>[]>();
  for (const e of etapes) { const k = String(e.dossier_id); parDossier.set(k, [...(parDossier.get(k) ?? []), { date: e.date, texte: e.texte, url: e.url }]); }
  return {
    format: FORMAT, version_format: VERSION_FORMAT, exporte_le: new Date().toISOString(),
    client: { slug: t.slug, nom: t.nom },
    configuration: {
      publiee: pub ? { version: pub.version, data: pub.data } : null,
      brouillon: br ? { version: br.version, data: br.data } : null,
      versions: versions as Sauvegarde["configuration"]["versions"],
    },
    historique, executions,
    dossiers: dossiers.map(({ id, ...d }) => ({ ...d, etapes: parDossier.get(String(id)) ?? [] })),
    actions, avis, collecte, tendances, lectures, sources_apprises,
  };
}

const txt = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const ent = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
const date = (v: unknown) => { const d = new Date(String(v ?? "")); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

/**
 * Restauration : la configuration revient en brouillon (à relire puis publier) ;
 * l'historique, le journal, les dossiers, les actions et les retours sont complétés : seules les lignes absentes sont ajoutées
 * (jamais de doublon, jamais d'écrasement de données existantes).
 */
export async function restaurer(tid: number, s: Sauvegarde) {
  if (s?.format !== FORMAT) throw new Error("Ce fichier n'est pas une sauvegarde Echo.");
  const q = sql();
  const bilan = { configuration: false, historique: 0, executions: 0, dossiers: 0, actions: 0, avis: 0, collecte: 0 };
  const cfg = s.configuration?.brouillon?.data ?? s.configuration?.publiee?.data;
  if (cfg && typeof cfg === "object") {
    await saveWorking(tid, cfg, `Restauration de la sauvegarde du ${String(s.exporte_le).slice(0, 10)}`);
    bilan.configuration = true;
  }
  for (const a of Array.isArray(s.historique) ? s.historique : []) {
    if (!txt(a.titre)) continue;
    const d = date(a.date_envoi) ?? new Date().toISOString();
    const r = (await q`INSERT INTO historique (tenant_id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, resume, destinataires, sources, confirmations, proximite)
      SELECT ${tid}, ${d}::timestamptz, ${txt(a.theme)}, ${txt(a.titre)}, ${txt(a.url)}, ${txt(a.source)}, ${ent(a.score)},
             ${txt(a.impact_type)}, ${txt(a.impact_niveau)}, ${txt(a.resume)}, ${Array.isArray(a.destinataires) ? a.destinataires.map(String) : []}::text[],
             ${a.sources ? JSON.stringify(a.sources) : null}::jsonb, ${ent(a.confirmations)}, ${txt(a.proximite)}
      WHERE NOT EXISTS (SELECT 1 FROM historique WHERE tenant_id = ${tid} AND titre = ${txt(a.titre)} AND date_envoi::date = ${d}::timestamptz::date)
      RETURNING id`) as unknown[];
    bilan.historique += r.length;
  }
  if (bilan.historique) await q`UPDATE tenants SET historique_importe = true WHERE id = ${tid}`;
  for (const e of Array.isArray(s.executions) ? s.executions : []) {
    const d = date(e.created_at);
    if (!d) continue;
    const r = (await q`INSERT INTO executions (tenant_id, created_at, mode, statut, articles_collectes, articles_retenus, mails_envoyes, duree_secondes, resume, erreur, details)
      SELECT ${tid}, ${d}::timestamptz, ${txt(e.mode) ?? "reel"}, ${txt(e.statut) ?? "ok"}, ${ent(e.articles_collectes)}, ${ent(e.articles_retenus)},
             ${ent(e.mails_envoyes)}, ${ent(e.duree_secondes)}, ${txt(e.resume)}, ${txt(e.erreur)}, ${e.details ? JSON.stringify(e.details) : null}::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM executions WHERE tenant_id = ${tid} AND created_at = ${d}::timestamptz)
      RETURNING id`) as unknown[];
    bilan.executions += r.length;
  }
  for (const d of Array.isArray(s.dossiers) ? s.dossiers : []) {
    if (!txt(d.nom)) continue;
    const r = (await q`INSERT INTO dossiers (tenant_id, nom, description, statut, etat, echeances)
      SELECT ${tid}, ${txt(d.nom)}, ${txt(d.description)}, ${d.statut === "clos" ? "clos" : "ouvert"}, ${txt(d.etat)}, ${JSON.stringify(Array.isArray(d.echeances) ? d.echeances : [])}::jsonb
      WHERE NOT EXISTS (SELECT 1 FROM dossiers WHERE tenant_id = ${tid} AND lower(nom) = lower(${txt(d.nom)}))
      RETURNING id`) as { id: number }[];
    if (!r.length) continue;
    for (const e of (Array.isArray(d.etapes) ? d.etapes : []) as Record<string, unknown>[]) {
      if (!txt(e.texte)) continue;
      await q`INSERT INTO dossier_etapes (dossier_id, date, texte, url) VALUES (${r[0].id}, ${(date(e.date) ?? new Date().toISOString()).slice(0, 10)}::date, ${txt(e.texte)}, ${txt(e.url)})`;
    }
    bilan.dossiers++;
  }
  for (const a of Array.isArray(s.actions) ? s.actions : []) {
    if (!txt(a.titre)) continue;
    const statut = ["ouverte", "faite", "ecartee"].includes(String(a.statut)) ? String(a.statut) : "ouverte";
    const ech = date(a.echeance);
    const r = (await q`INSERT INTO actions (tenant_id, titre, detail, responsable, echeance, enjeu, statut, source_titre, source_url, dossier_id, created_at)
      SELECT ${tid}, ${txt(a.titre)}, ${txt(a.detail)}, ${txt(a.responsable)}, ${ech ? ech.slice(0, 10) : null}::date, ${txt(a.enjeu)}, ${statut}, ${txt(a.source_titre)}, ${txt(a.source_url)},
             (SELECT id FROM dossiers WHERE tenant_id = ${tid} AND lower(nom) = lower(${txt(a.dossier) ?? ""}) LIMIT 1), ${date(a.created_at) ?? new Date().toISOString()}::timestamptz
      WHERE NOT EXISTS (SELECT 1 FROM actions WHERE tenant_id = ${tid} AND titre = ${txt(a.titre)})
      RETURNING id`) as unknown[];
    bilan.actions += r.length;
  }
  for (const a of Array.isArray(s.avis) ? s.avis : []) {
    const id = txt(a.id);
    if (!id || !txt(a.titre) || !["utile", "hors_sujet"].includes(String(a.valeur))) continue;
    await q`INSERT INTO avis_liens (id, tenant_id, email, titre, url, theme, mode, created_at)
      VALUES (${id}, ${tid}, ${txt(a.email)}, ${txt(a.titre)}, ${txt(a.url)}, ${txt(a.theme)}, ${txt(a.mode) ?? "reel"}, ${date(a.created_at) ?? new Date().toISOString()}::timestamptz)
      ON CONFLICT (id) DO NOTHING`;
    const r = (await q`INSERT INTO avis (lien_id, tenant_id, valeur, updated_at)
      SELECT ${id}, ${tid}, ${String(a.valeur)}, ${date(a.updated_at) ?? new Date().toISOString()}::timestamptz
      WHERE EXISTS (SELECT 1 FROM avis_liens WHERE id = ${id} AND tenant_id = ${tid})
      ON CONFLICT (lien_id) DO NOTHING RETURNING lien_id`) as unknown[];
    bilan.avis += r.length;
  }
  for (const c of Array.isArray(s.collecte) ? s.collecte : []) {
    if (!txt(c.cle) || !txt(c.titre) || !date(c.date)) continue;
    const r = (await q`INSERT INTO collecte (tenant_id, cle, date, titre, url, source, extrait, origine, sujets, created_at)
      VALUES (${tid}, ${txt(c.cle)}, ${date(c.date)}::timestamptz, ${txt(c.titre)}, ${txt(c.url)}, ${txt(c.source)}, ${txt(c.extrait)}, ${txt(c.origine) ?? "flux"},
              ${Array.isArray(c.sujets) ? c.sujets.map(String) : []}::text[], ${date(c.created_at) ?? date(c.date)}::timestamptz)
      ON CONFLICT (tenant_id, cle) DO NOTHING RETURNING id`) as unknown[];
    bilan.collecte += r.length;
  }
  for (const x of Array.isArray(s.tendances) ? s.tendances : []) {
    const d = date(x.detecte_le);
    if (!txt(x.nom) || !txt(x.type) || !d) continue;
    await q`INSERT INTO tendances (tenant_id, type, nom, recents, habituel, sources, villes, articles, commentaire, detecte_le, emis_le)
      SELECT ${tid}, ${txt(x.type)}, ${txt(x.nom)}, ${ent(x.recents) ?? 0}, ${Number(x.habituel) || 0}, ${ent(x.sources) ?? 0}, ${JSON.stringify(x.villes ?? [])}::jsonb, ${JSON.stringify(x.articles ?? [])}::jsonb,
             ${txt(x.analyse)}, ${d}::timestamptz, ${date(x.emis_le)}::timestamptz
      WHERE NOT EXISTS (SELECT 1 FROM tendances WHERE tenant_id = ${tid} AND type = ${txt(x.type)} AND nom = ${txt(x.nom)} AND detecte_le = ${d}::timestamptz)`;
  }
  for (const l of Array.isArray(s.lectures) ? s.lectures : []) {
    const id = txt(l.id);
    if (!id || !txt(l.titre)) continue;
    await q`INSERT INTO avis_liens (id, tenant_id, email, titre, url, theme, mode, source, score, origine, created_at)
      VALUES (${id}, ${tid}, ${txt(l.email)}, ${txt(l.titre)}, ${txt(l.url)}, ${txt(l.theme)}, ${txt(l.mode) ?? "reel"}, ${txt(l.source)}, ${ent(l.score)}, ${txt(l.origine) ?? "article"}, ${date(l.created_at) ?? new Date().toISOString()}::timestamptz)
      ON CONFLICT (id) DO NOTHING`;
    const deja = (await q`SELECT count(*)::int AS n FROM lectures WHERE lien_id = ${id}`) as { n: number }[];
    if (deja[0].n) continue;
    for (const c of (Array.isArray(l.clics) ? l.clics : []) as Record<string, unknown>[]) {
      const d = date(c.created_at); if (!d) continue;
      await q`INSERT INTO lectures (lien_id, tenant_id, created_at, suspect) SELECT ${id}, ${tid}, ${d}::timestamptz, ${c.suspect === true} WHERE EXISTS (SELECT 1 FROM avis_liens WHERE id = ${id} AND tenant_id = ${tid})`;
    }
  }
  for (const a of Array.isArray(s.sources_apprises) ? s.sources_apprises : []) {
    if (!txt(a.domaine)) continue;
    await q`INSERT INTO sources_apprises (tenant_id, domaine, url, statut, articles, raison, decouverte_le, verifie_le)
      VALUES (${tid}, ${txt(a.domaine)}, ${txt(a.url)}, ${txt(a.statut) ?? "active"}, ${ent(a.articles) ?? 0}, ${txt(a.raison)}, ${date(a.decouverte_le) ?? new Date().toISOString()}::timestamptz, ${date(a.verifie_le) ?? new Date().toISOString()}::timestamptz)
      ON CONFLICT (tenant_id, domaine) DO NOTHING`;
  }
  return bilan;
}
