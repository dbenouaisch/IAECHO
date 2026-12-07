import { sql } from "./db";
import { joursGeneraux, joursHorsGeneral, unionJours } from "./planning";
import { nbProposes } from "./decision";
import { controles } from "./references";
import { regrouper, vue } from "./themes";
import { published } from "./config";
import { tokenEnvName } from "./tenants";

type Cfg = Record<string, any>;

export type Verif = { ok: boolean; niveau: "ok" | "warn" | "ko"; libelle: string; detail?: string; lien?: string };

export type Pilotage = {
  satisfaction: { utile: number; hors_sujet: number; taux: number | null; avant: number | null };
  dernierEnvoi: { date: string; destinataires: string[]; articles: number } | null;
  derniereExecution: { date: string; statut: string; mode: string; resume: string | null; erreur: string | null } | null;
  prochainEnvoi: string | null;
  parJour: { jour: string; n: number }[];
  impacts: { opportunite: number; info: number; risque: number };
  parTheme: { theme: string; envoyes: number; utile: number; hors_sujet: number }[];
  editions30: { succes: number; echec: number; vide: number };
  lecteurs: number;
  verifs: Verif[];
  flux: { lisibles: number; total: number; illisibles: string[] } | null;
};

const JOURS_FR = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];

/** Prochaine édition automatique selon planning.jours (heure fixée par la tâche Claude : 7 h 50). */
function prochainEnvoi(cfg: Cfg): string | null {
  const p = cfg.planning ?? {};
  if (p.actif === false) return null;
  // Jours où au moins un lecteur actif est servi (chaque lecteur peut avoir ses jours) ; sans lecteur, le planning général.
  const union = unionJours(cfg);
  const jours: string[] = union.length ? union : joursGeneraux(cfg);
  const heure = /^\d{1,2}:\d{2}$/.test(p.heure ?? "") ? p.heure : "07:50";
  const [h, m] = heure.split(":").map(Number);
  const now = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getTime() + i * 864e5);
    const paris = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
    const jour = JOURS_FR[paris.getDay()];
    if (!jours.includes(jour)) continue;
    paris.setHours(h, m, 0, 0);
    const maintenantParis = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
    if (i === 0 && paris <= maintenantParis) continue;
    return `${["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][paris.getDay()]} ${paris.getDate()} ${paris.toLocaleDateString("fr-FR", { month: "long" })} à ${heure.replace(":", " h ")}`;
  }
  return null;
}

export async function pilotage(tenantId: number, slug: string): Promise<Pilotage> {
  const q = sql();
  const [pub, avis, avisAvant, dernier, execs, parJour, impacts, parTheme, parThemeAvis, tenantRow] = await Promise.all([
    published(tenantId),
    q`SELECT count(*) FILTER (WHERE valeur='utile')::int AS u, count(*) FILTER (WHERE valeur='hors_sujet')::int AS h
      FROM avis WHERE tenant_id=${tenantId} AND updated_at > now() - interval '30 days'`,
    q`SELECT count(*) FILTER (WHERE valeur='utile')::int AS u, count(*) FILTER (WHERE valeur='hors_sujet')::int AS h
      FROM avis WHERE tenant_id=${tenantId} AND updated_at BETWEEN now() - interval '60 days' AND now() - interval '30 days'`,
    // Dernier envoi : les articles d'une même édition sont inscrits à quelques secondes d'écart ; on compte ceux de la même demi-heure, aux mêmes lecteurs.
    q`WITH d AS (SELECT date_envoi, destinataires FROM historique WHERE tenant_id=${tenantId} AND (destinataires IS NULL OR cardinality(destinataires) > 0)
        ORDER BY date_envoi DESC LIMIT 1)
      SELECT d.date_envoi, d.destinataires, (SELECT count(*)::int FROM historique h WHERE h.tenant_id=${tenantId}
        AND h.destinataires IS NOT DISTINCT FROM d.destinataires AND h.date_envoi > d.date_envoi - interval '30 minutes' AND h.date_envoi <= d.date_envoi) AS n FROM d`,
    q`SELECT created_at, statut, mode, resume, erreur, details FROM executions WHERE tenant_id=${tenantId} ORDER BY created_at DESC LIMIT 60`,
    q`SELECT to_char(date_envoi AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour, count(*)::int AS n FROM historique
      WHERE tenant_id=${tenantId} AND date_envoi > now() - interval '30 days' GROUP BY 1 ORDER BY 1`,
    q`SELECT coalesce(impact_type,'info') AS t, count(*)::int AS n FROM historique
      WHERE tenant_id=${tenantId} AND date_envoi > now() - interval '30 days' GROUP BY 1`,
    q`SELECT coalesce(theme,'—') AS theme, count(*)::int AS n FROM historique
      WHERE tenant_id=${tenantId} AND date_envoi > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC`,
    q`SELECT coalesce(l.theme,'—') AS theme, count(*) FILTER (WHERE a.valeur='utile')::int AS u, count(*) FILTER (WHERE a.valeur='hors_sujet')::int AS h
      FROM avis a JOIN avis_liens l ON l.id=a.lien_id WHERE a.tenant_id=${tenantId} AND a.updated_at > now() - interval '30 days' GROUP BY 1`,
    q`SELECT token_hash, routine_hint, actif FROM tenants WHERE id=${tenantId}`,
  ]) as [any, any[], any[], any[], any[], any[], any[], any[], any[], any[]];

  const cfg: Cfg = pub?.data ?? {};
  const a = avis[0] ?? { u: 0, h: 0 }, b = avisAvant[0] ?? { u: 0, h: 0 };
  const taux = a.u + a.h ? Math.round((100 * a.u) / (a.u + a.h)) : null;
  const avant = b.u + b.h ? Math.round((100 * b.u) / (b.u + b.h)) : null;

  const derExec = execs[0] ?? null;
  const execs30 = execs.filter((e) => new Date(e.created_at).getTime() > Date.now() - 30 * 864e5 && e.mode === "reel");
  const editions30 = {
    succes: execs30.filter((e) => e.statut === "succes").length,
    echec: execs30.filter((e) => e.statut === "echec").length,
    vide: execs30.filter((e) => e.statut === "rien_a_envoyer").length,
  };

  // Jours sans envoi affichés à 0 sur les 30 derniers jours.
  const map = new Map(parJour.map((r) => [r.jour, r.n]));
  const serie: { jour: string; n: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5);
    const k = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
    serie.push({ jour: k, n: map.get(k) ?? 0 });
  }

  const imp = { opportunite: 0, info: 0, risque: 0 };
  for (const r of impacts) { const k = String(r.t) as keyof typeof imp; if (k in imp) imp[k] += r.n; else imp.info += r.n; }

  const avisR = regrouper(parThemeAvis as any[], cfg, "theme", ["u", "h"]);
  const envR = regrouper(parTheme as any[], cfg, "theme", ["n"]);
  const avisTheme = new Map(avisR.map((r) => [r.theme, r]));
  const themesCfg: string[] = vue(cfg).themes.filter((t) => t.actif).map((t) => t.nom);
  const nomsTheme = [...new Set([...themesCfg, ...envR.map((r) => r.theme), ...avisR.map((r) => r.theme)])];
  const envoyesTheme = new Map(envR.map((r) => [r.theme, r.n]));
  const pt = nomsTheme.map((theme) => ({ theme, envoyes: envoyesTheme.get(theme) ?? 0, utile: avisTheme.get(theme)?.u ?? 0, hors_sujet: avisTheme.get(theme)?.h ?? 0 }))
    .sort((x, y) => y.envoyes - x.envoyes || y.hors_sujet - x.hors_sujet);

  // Flux : état du dernier passage (details.flux_illisibles) rapporté au nombre de flux configurés.
  const fluxCfg = vue(cfg).sources.filter((x) => x.actif).map((x) => x.url);
  const derReel = execs.find((e) => e.mode === "reel" && e.details);
  const illisibles: string[] = Array.isArray(derReel?.details?.flux_illisibles) ? derReel.details.flux_illisibles.map(String) : [];
  const flux = fluxCfg.length ? { lisibles: Math.max(0, fluxCfg.length - illisibles.length), total: fluxCfg.length, illisibles } : null;

  const t0 = tenantRow[0] ?? {};
  const dests: Cfg[] = (cfg.destinataires ?? []).filter((d: Cfg) => d.actif !== false);
  const verifs: Verif[] = [];
  const base = `/admin/${slug}`;
  verifs.push(pub ? { ok: true, niveau: "ok", libelle: `Configuration publiée (v${pub.version})` } : { ok: false, niveau: "ko", libelle: "Aucune configuration publiée", detail: "Echo ne peut rien envoyer tant qu'une version n'est pas publiée.", lien: `${base}/reglages` });
  verifs.push(cfg.planning?.actif === false ? { ok: false, niveau: "warn", libelle: "Agent en pause", detail: "Aucune édition réelle ne part.", lien: `${base}/reglages` } : { ok: true, niveau: "ok", libelle: "Agent actif" });
  verifs.push(dests.length ? { ok: true, niveau: "ok", libelle: `${dests.length} destinataire${dests.length > 1 ? "s" : ""} actif${dests.length > 1 ? "s" : ""}` } : { ok: false, niveau: "ko", libelle: "Aucun destinataire actif", lien: `${base}/destinataires` });
  const hors = joursHorsGeneral(cfg);
  if (hors.length) verifs.push({ ok: false, niveau: "warn", libelle: `Un lecteur attend Echo le ${hors.join(", ")}, hors planning général`, detail: "Vérifiez que la tâche planifiée Claude tourne aussi ce jour-là.", lien: `${base}/destinataires` });
  const themesActifs = vue(cfg).themes.filter((t) => t.actif).length;
  verifs.push(themesActifs ? { ok: true, niveau: "ok", libelle: `${themesActifs} thèmes actifs` } : { ok: false, niveau: "ko", libelle: "Aucun thème actif", lien: `${base}/themes` });
  if (flux) verifs.push(illisibles.length ? { ok: false, niveau: "warn", libelle: `${illisibles.length} flux illisible${illisibles.length > 1 ? "s" : ""} au dernier passage`, detail: illisibles.join(", "), lien: `${base}/themes` } : { ok: true, niveau: "ok", libelle: `${flux.total} flux RSS lisibles au dernier passage` });
  verifs.push(cfg.consignes?.contexte_entreprise && cfg.consignes?.criteres_pertinence ? { ok: true, niveau: "ok", libelle: "Contexte et critères de pertinence renseignés" } : { ok: false, niveau: "warn", libelle: "Consignes incomplètes", detail: "Le contexte de l'entreprise et les critères de pertinence font la qualité de la veille.", lien: `${base}/consignes` });
  for (const c of controles(cfg)) verifs.push({ ok: false, niveau: "warn", libelle: c.libelle, detail: c.detail, lien: `${base}/${c.lien}` });
  if (!controles(cfg).length && (cfg.entreprise?.concurrents ?? []).length) verifs.push({ ok: true, niveau: "ok", libelle: "Thèmes et consignes alignés sur le dossier d'entreprise" });
  verifs.push(cfg.alertes?.email ? { ok: true, niveau: "ok", libelle: "Adresse d'alerte renseignée" } : { ok: false, niveau: "warn", libelle: "Pas d'adresse d'alerte", detail: "Vous ne serez pas prévenu en cas d'échec.", lien: `${base}/reglages` });
  verifs.push(t0.token_hash || process.env[tokenEnvName(slug)] ? { ok: true, niveau: "ok", libelle: "Connecteur Claude relié" } : { ok: false, niveau: "ko", libelle: "Aucun jeton de connecteur", detail: "Claude ne peut pas lire la configuration." });
  if (derExec?.statut === "echec") verifs.push({ ok: false, niveau: "ko", libelle: "Dernière exécution en échec", detail: derExec.erreur ?? derExec.resume ?? undefined, lien: `${base}/editions` });
  if (derExec && Date.now() - new Date(derExec.created_at).getTime() > 4 * 864e5 && cfg.planning?.actif !== false) verifs.push({ ok: false, niveau: "warn", libelle: "Aucune exécution depuis plus de 4 jours", lien: `${base}/editions` });
  const proposes = await nbProposes(tenantId).catch(() => 0);
  if (proposes) verifs.push({ ok: false, niveau: "warn", libelle: `${proposes} dossier${proposes > 1 ? "s" : ""} proposé${proposes > 1 ? "s" : ""} par Echo à valider`, detail: "Acceptez-les pour qu'ils entrent dans l'agenda du mail, ou refusez-les.", lien: `${base}/dossiers` });

  const d0 = dernier[0];
  return {
    satisfaction: { utile: a.u, hors_sujet: a.h, taux, avant },
    dernierEnvoi: d0 ? { date: d0.date_envoi, destinataires: (d0.destinataires ?? []) as string[], articles: d0.n } : null,
    derniereExecution: derExec ? { date: derExec.created_at, statut: derExec.statut, mode: derExec.mode, resume: derExec.resume, erreur: derExec.erreur } : null,
    prochainEnvoi: prochainEnvoi(cfg),
    parJour: serie,
    impacts: imp,
    parTheme: pt,
    editions30,
    lecteurs: dests.length,
    verifs,
    flux,
  };
}

/** Statistiques par destinataire : dernier envoi et articles reçus sur 30 jours. */
export async function statsDestinataires(tenantId: number) {
  const rows = (await sql()`SELECT d AS email, max(date_envoi) AS dernier, count(*) FILTER (WHERE date_envoi > now() - interval '30 days')::int AS n30
    FROM historique h, unnest(h.destinataires) AS d WHERE h.tenant_id=${tenantId} GROUP BY d`) as { email: string; dernier: string; n30: number }[];
  return new Map(rows.map((r) => [r.email.toLowerCase(), r]));
}

/** Statistiques par thème : envoyés 30 j, retours, flux illisibles au dernier passage. */
export async function statsThemes(tenantId: number, cfg: Cfg = {}) {
  const q = sql();
  const [env, av, ex] = await Promise.all([
    q`SELECT coalesce(theme,'—') AS theme, count(*)::int AS n, max(date_envoi) AS dernier FROM historique WHERE tenant_id=${tenantId} AND date_envoi > now() - interval '30 days' GROUP BY 1`,
    q`SELECT coalesce(l.theme,'—') AS theme, count(*) FILTER (WHERE a.valeur='utile')::int AS u, count(*) FILTER (WHERE a.valeur='hors_sujet')::int AS h
      FROM avis a JOIN avis_liens l ON l.id=a.lien_id WHERE a.tenant_id=${tenantId} AND a.updated_at > now() - interval '30 days' GROUP BY 1`,
    q`SELECT details FROM executions WHERE tenant_id=${tenantId} AND mode='reel' AND details IS NOT NULL ORDER BY created_at DESC LIMIT 1`,
  ]) as [any[], any[], any[]];
  const illisibles = new Set<string>(Array.isArray(ex[0]?.details?.flux_illisibles) ? ex[0].details.flux_illisibles.map(String) : []);
  const envG = new Map<string, { n: number; dernier: string }>();
  for (const r of regrouper(env.map((x) => ({ ...x })), cfg, "theme", ["n"])) envG.set(r.theme, { n: r.n, dernier: env.filter((x) => regrouper([{ ...x }], cfg, "theme", [])[0].theme === r.theme).map((x) => String(x.dernier)).sort().pop() ?? String(r.dernier) });
  return {
    envoyes: envG,
    avis: new Map(regrouper(av.map((x) => ({ ...x })), cfg, "theme", ["u", "h"]).map((r) => [r.theme, { u: r.u, h: r.h }])),
    illisibles,
  };
}
