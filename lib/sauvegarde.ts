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
};

export async function exporter(t: { id: number; slug: string; nom: string }): Promise<Sauvegarde> {
  const q = sql();
  const [pub, br, versions, historique, executions, dossiers, etapes, actions, avis] = await Promise.all([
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
    actions, avis,
  };
}

const txt = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const ent = (v: unknown) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
const date = (v: unknown) => { const d = new Date(String(v ?? "")); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };

/**
 * Restauration : la configuration revient en brouillon (à relire puis publier) ;
 * l'historique, le journal, les dossiers, les actions et les retours ne sont repris que si le client n'en a aucun
 * (jamais de doublon, jamais d'écrasement de données existantes).
 */
export async function restaurer(tid: number, s: Sauvegarde) {
  if (s?.format !== FORMAT) throw new Error("Ce fichier n'est pas une sauvegarde Echo.");
  const q = sql();
  const bilan = { configuration: false, historique: 0, executions: 0, dossiers: 0, actions: 0, avis: 0 };
  const cfg = s.configuration?.brouillon?.data ?? s.configuration?.publiee?.data;
  if (cfg && typeof cfg === "object") {
    await saveWorking(tid, cfg, `Restauration de la sauvegarde du ${String(s.exporte_le).slice(0, 10)}`);
    bilan.configuration = true;
  }
  const vide = async (table: "historique" | "executions" | "dossiers" | "actions" | "avis") => {
    const r = (table === "historique" ? await q`SELECT count(*)::int AS n FROM historique WHERE tenant_id = ${tid}`
      : table === "executions" ? await q`SELECT count(*)::int AS n FROM executions WHERE tenant_id = ${tid}`
      : table === "dossiers" ? await q`SELECT count(*)::int AS n FROM dossiers WHERE tenant_id = ${tid}`
      : table === "actions" ? await q`SELECT count(*)::int AS n FROM actions WHERE tenant_id = ${tid}`
      : await q`SELECT count(*)::int AS n FROM avis WHERE tenant_id = ${tid}`) as { n: number }[];
    return r[0].n === 0;
  };
  if (Array.isArray(s.historique) && s.historique.length && await vide("historique")) {
    for (const a of s.historique) {
      if (!txt(a.titre)) continue;
      await q`INSERT INTO historique (tenant_id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, resume, destinataires, sources, confirmations, proximite)
        VALUES (${tid}, ${date(a.date_envoi) ?? new Date().toISOString()}::timestamptz, ${txt(a.theme)}, ${txt(a.titre)}, ${txt(a.url)}, ${txt(a.source)}, ${ent(a.score)},
                ${txt(a.impact_type)}, ${txt(a.impact_niveau)}, ${txt(a.resume)}, ${Array.isArray(a.destinataires) ? a.destinataires.map(String) : []},
                ${a.sources ? JSON.stringify(a.sources) : null}::jsonb, ${ent(a.confirmations)}, ${txt(a.proximite)})`;
      bilan.historique++;
    }
    await q`UPDATE tenants SET historique_importe = true WHERE id = ${tid}`;
  }
  if (Array.isArray(s.executions) && s.executions.length && await vide("executions")) {
    for (const e of s.executions) {
      await q`INSERT INTO executions (tenant_id, created_at, mode, statut, articles_collectes, articles_retenus, mails_envoyes, duree_secondes, resume, erreur, details)
        VALUES (${tid}, ${date(e.created_at) ?? new Date().toISOString()}::timestamptz, ${txt(e.mode) ?? "reel"}, ${txt(e.statut) ?? "ok"}, ${ent(e.articles_collectes)}, ${ent(e.articles_retenus)},
                ${ent(e.mails_envoyes)}, ${ent(e.duree_secondes)}, ${txt(e.resume)}, ${txt(e.erreur)}, ${e.details ? JSON.stringify(e.details) : null}::jsonb)`;
      bilan.executions++;
    }
  }
  const ids = new Map<string, number>();
  if (Array.isArray(s.dossiers) && s.dossiers.length && await vide("dossiers")) {
    for (const d of s.dossiers) {
      if (!txt(d.nom)) continue;
      const r = (await q`INSERT INTO dossiers (tenant_id, nom, description, statut, etat, echeances)
        VALUES (${tid}, ${txt(d.nom)}, ${txt(d.description)}, ${d.statut === "clos" ? "clos" : "ouvert"}, ${txt(d.etat)}, ${JSON.stringify(Array.isArray(d.echeances) ? d.echeances : [])}::jsonb)
        ON CONFLICT DO NOTHING RETURNING id`) as { id: number }[];
      if (!r.length) continue;
      ids.set(String(d.nom).toLowerCase(), r[0].id);
      for (const e of (Array.isArray(d.etapes) ? d.etapes : []) as Record<string, unknown>[]) {
        if (!txt(e.texte)) continue;
        await q`INSERT INTO dossier_etapes (dossier_id, date, texte, url) VALUES (${r[0].id}, ${(date(e.date) ?? new Date().toISOString()).slice(0, 10)}::date, ${txt(e.texte)}, ${txt(e.url)})`;
      }
      bilan.dossiers++;
    }
  }
  if (Array.isArray(s.actions) && s.actions.length && await vide("actions")) {
    for (const a of s.actions) {
      if (!txt(a.titre)) continue;
      const statut = ["ouverte", "faite", "ecartee"].includes(String(a.statut)) ? String(a.statut) : "ouverte";
      const ech = date(a.echeance);
      await q`INSERT INTO actions (tenant_id, titre, detail, responsable, echeance, enjeu, statut, source_titre, source_url, dossier_id)
        VALUES (${tid}, ${txt(a.titre)}, ${txt(a.detail)}, ${txt(a.responsable)}, ${ech ? ech.slice(0, 10) : null}::date, ${txt(a.enjeu)}, ${statut}, ${txt(a.source_titre)}, ${txt(a.source_url)},
                ${ids.get(String(a.dossier ?? "").toLowerCase()) ?? null})`;
      bilan.actions++;
    }
  }
  if (Array.isArray(s.avis) && s.avis.length && await vide("avis")) {
    for (const a of s.avis) {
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
  }
  return bilan;
}
