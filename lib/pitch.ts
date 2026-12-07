import { sql } from "./db";
import { vue } from "./themes";

type Cfg = Record<string, any>;

export type PointPitch = { ico: string; chiffre: string; unite?: string; titre: string; texte: string };
export type Rapport = { titre: string; points: { chiffre: string; texte: string }[]; note?: string };

/** Hypothèse affichée du temps de tri évité : une minute par article qu'un humain aurait parcouru. */
export const MINUTES_PAR_ARTICLE = 1;

const JOURS: Record<string, string> = { lun: "lundi", mar: "mardi", mer: "mercredi", jeu: "jeudi", ven: "vendredi", sam: "samedi", dim: "dimanche" };
const pl = (n: number, s: string, p = s + "s") => `${n} ${n > 1 ? p : s}`;

/** Les six arguments d'Echo, version générique (page maître). Chiffres fixes et vérifiables dans le produit. */
export function pitchGenerique(): PointPitch[] {
  return [
    { ico: "⏰", chiffre: "0", unite: "action à lancer", titre: "Une veille qui tourne sans vous", texte: "Un bulletin avant 8 h, du lundi au vendredi. Les jours sans nouveauté, pas de mail : le silence est une information." },
    { ico: "🎯", chiffre: "1 à 5", unite: "note par article", titre: "Le bruit filtré, selon vos critères", texte: "Les alertes trouvent des mots ; Echo note chaque article sur ce qui compte pour vous et écarte homonymes et communiqués vides." },
    { ico: "📍", chiffre: "100 %", unite: "de votre contexte", titre: "Il connaît votre entreprise", texte: "Sites, concurrents, marques, projets : une info nationale devient « près de votre centre de… »." },
    { ico: "💡", chiffre: "3 à 5", unite: "lignes à lire", titre: "Ce que ça change, et quoi faire", texte: "Chaque article : opportunité ou risque, l'enjeu pour vous, une action. L'essentiel du jour se lit en une minute." },
    { ico: "🗂️", chiffre: "180", unite: "jours de mémoire", titre: "Il se souvient de tout", texte: "Pas de répétition, dossiers suivis d'une édition à l'autre, point de la semaine, et les tendances qui montent repérées avant la presse." },
    { ico: "🧠", chiffre: "0", unite: "réglage à faire", titre: "Il apprend seul, lecteur par lecteur", texte: "Ce que chacun ouvre, les recherches qui rapportent, les sites à lire directement, le bon seuil par thème : il s'affine à chaque édition." },
  ];
}

/** Ce que ça rapporte, version générique. */
export function rapportGenerique(): Rapport {
  return {
    titre: "Ce que ça rapporte",
    points: [
      { chiffre: "Du temps", texte: "Le tri d'une veille manuelle disparaît : vos équipes lisent cinq lignes au lieu de parcourir des dizaines d'articles." },
      { chiffre: "De l'avance", texte: "Un concurrent qui s'installe près de vous, une règle de remboursement qui change : vous le savez le matin même, avant d'en subir l'effet." },
      { chiffre: "De meilleures décisions", texte: "Chaque info arrive avec son enjeu chiffré quand c'est possible et l'action à mener : on décide sur des faits, pas sur des impressions." },
    ],
  };
}

/** Les six mêmes arguments, chiffrés avec les données réelles d'un client (configuration publiée + 30 derniers jours). */
export async function pitchClient(tenantId: number, cfg: Cfg): Promise<PointPitch[]> {
  const q = sql();
  const [ex, hist, avis, act, dos, apr] = await Promise.all([
    q`SELECT count(*) FILTER (WHERE statut = 'succes')::int AS envoyees, count(*) FILTER (WHERE statut = 'rien_a_envoyer')::int AS vides,
        coalesce(sum(articles_collectes), 0)::int AS collectes, coalesce(sum(articles_retenus), 0)::int AS retenus
      FROM executions WHERE tenant_id = ${tenantId} AND mode = 'reel' AND created_at > now() - interval '30 days'`,
    q`SELECT count(*)::int AS n, count(*) FILTER (WHERE impact_type = 'opportunite')::int AS opp, count(*) FILTER (WHERE impact_type = 'risque')::int AS risques,
        count(*) FILTER (WHERE proximite IS NOT NULL)::int AS proches, count(*) FILTER (WHERE confirmations >= 2)::int AS confirmes
      FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`,
    q`SELECT count(*) FILTER (WHERE valeur = 'utile')::int AS u, count(*) FILTER (WHERE valeur = 'hors_sujet')::int AS h FROM avis WHERE tenant_id = ${tenantId} AND updated_at > now() - interval '30 days'`,
    q`SELECT count(*)::int AS n, count(*) FILTER (WHERE statut = 'faite')::int AS faites FROM actions WHERE tenant_id = ${tenantId}`,
    q`SELECT count(*) FILTER (WHERE statut = 'ouvert')::int AS ouverts FROM dossiers WHERE tenant_id = ${tenantId}`,
    q`SELECT (SELECT count(*)::int FROM collecte WHERE tenant_id = ${tenantId}) AS memoire,
        (SELECT count(*)::int FROM tendances WHERE tenant_id = ${tenantId} AND detecte_le > now() - interval '30 days') AS tendances,
        (SELECT count(DISTINCT x.lien_id)::int FROM lectures x WHERE x.tenant_id = ${tenantId} AND NOT x.suspect AND x.created_at > now() - interval '30 days') AS lus,
        (SELECT count(*)::int FROM sources_apprises WHERE tenant_id = ${tenantId} AND statut = 'active') AS apprises`.catch(() => [{}]),
  ]) as [any[], any[], any[], any[], any[], any[]];
  const e = ex[0] ?? {}, h = hist[0] ?? {}, a = avis[0] ?? {}, d = dos[0] ?? {};
  const ap = { memoire: 0, tendances: 0, lus: 0, apprises: 0, ...(apr[0] ?? {}) };
  void act;

  const nom: string = cfg.entreprise?.nom ?? "votre entreprise";
  const p = cfg.planning ?? {};
  const jours: string[] = p.jours ?? ["lun", "mar", "mer", "jeu", "ven"];
  const joursTxt = jours.length === 5 && jours.join() === "lun,mar,mer,jeu,ven" ? "du lundi au vendredi" : jours.map((j) => JOURS[j] ?? j).join(", ");
  const themes = vue(cfg).themes.filter((t) => t.actif);
  const flux = vue(cfg).sources.filter((x) => x.actif).length;
  const sites = (cfg.entreprise?.implantations ?? []).length;
  const concurrents = (cfg.entreprise?.concurrents ?? []).length;
  const marques = (cfg.consignes?.contexte_entreprise ? 1 : 0);
  const dests: Cfg[] = (cfg.destinataires ?? []).filter((x: Cfg) => x.actif !== false);
  const formats = new Set(dests.map((x: Cfg) => x.format ?? "complet")).size;
  const scoreMin = cfg.analyse?.score_min ?? 3;
  const antiRep = cfg.analyse?.anti_repetition_jours ?? 3;
  const nAvis = (a.u ?? 0) + (a.h ?? 0);
  const tauxUtile = nAvis ? Math.round((100 * a.u) / nAvis) : null;
  const ecartes = e.collectes > 0 ? Math.max(0, e.collectes - e.retenus) : 0;
  const pctEcarte = e.collectes > 0 ? Math.round((100 * ecartes) / e.collectes) : null;
  const heure = /^\d{1,2}:\d{2}$/.test(p.heure ?? "") ? String(p.heure).replace(/^0/, "").replace(":00", " h").replace(":", " h ") : "8 h";

  return [
    {
      ico: "⏰", chiffre: p.actif === false ? "pause" : e.envoyees ? String(e.envoyees) : heure, unite: p.actif === false ? "agent en pause" : e.envoyees ? `édition${e.envoyees > 1 ? "s" : ""} en 30 jours` : joursTxt,
      titre: "Une veille qui tourne sans vous",
      texte: `Bulletin ${joursTxt} vers ${heure}, sans rien lancer. ${e.vides ? `${pl(e.vides, "jour")} sans nouveauté : pas de mail.` : "Les jours sans nouveauté, pas de mail."}`,
    },
    {
      ico: "🎯", chiffre: pctEcarte !== null ? `${pctEcarte} %` : `≥ ${scoreMin}/5`, unite: pctEcarte !== null ? "de bruit écarté" : "pour être retenu",
      titre: "Le bruit filtré, selon vos critères",
      texte: pctEcarte !== null
        ? `${e.collectes} articles lus, ${e.retenus} retenus (note ≥ ${scoreMin}/5 sur vos critères) : le tri n'est plus à faire à la main.`
        : `Chaque article est noté de 1 à 5 sur vos critères ; en dessous de ${scoreMin}, il ne vous dérange pas.`,
    },
    {
      ico: "📍", chiffre: sites ? String(sites) : String(themes.length), unite: sites ? `site${sites > 1 ? "s" : ""} en mémoire` : `thème${themes.length > 1 ? "s" : ""} suivis`,
      titre: `Il connaît ${nom}`,
      texte: [sites ? `${pl(sites, "implantation")}` : null, concurrents ? `${pl(concurrents, "concurrent nommé", "concurrents nommés")}` : null, `${pl(themes.length, "thème")}`, flux ? `${pl(flux, "flux", "flux")} lus chaque matin` : null, marques ? "contexte d'entreprise" : null]
        .filter(Boolean).join(", ") + `. ${h.proches ? `${pl(h.proches, "signal", "signaux")} rapproché${h.proches > 1 ? "s" : ""} d'un de vos sites en 30 jours.` : "Une info nationale devient une info locale."}`,
    },
    {
      ico: "💡", chiffre: String(h.n ?? 0), unite: `article${h.n > 1 ? "s" : ""} envoyé${h.n > 1 ? "s" : ""} en 30 jours`,
      titre: "Ce que ça change, et quoi faire",
      texte: `${h.opp ? `${pl(h.opp, "opportunité")}` : "0 opportunité"}, ${h.risques ? `${pl(h.risques, "risque")}` : "0 risque"}, chacun avec l'enjeu pour ${nom} et une action. L'essentiel du jour se lit en une minute.`,
    },
    {
      ico: "🗂️", chiffre: d.ouverts ? String(d.ouverts) : String(antiRep), unite: d.ouverts ? `dossier${d.ouverts > 1 ? "s" : ""} suivi${d.ouverts > 1 ? "s" : ""}` : "jours sans répétition",
      titre: "Il se souvient de tout",
      texte: `Aucun sujet repris avant ${antiRep} jours, ${p.jour_recap && p.jour_recap !== "non" ? `point de la semaine le ${JOURS[p.jour_recap] ?? p.jour_recap}` : "point de la semaine"}, ${h.confirmes ? `${pl(h.confirmes, "signal confirmé", "signaux confirmés")} par plusieurs sources, ` : ""}${ap.tendances ? `${pl(ap.tendances, "tendance émergente détectée", "tendances émergentes détectées")}.` : (ap.memoire ? `${ap.memoire} articles en mémoire pour repérer les tendances qui montent.` : "et les tendances qui montent repérées avant la presse.")}`,
    },
    {
      ico: "🧠", chiffre: tauxUtile !== null ? `${tauxUtile} %` : "0", unite: tauxUtile !== null ? `jugé utile (${nAvis} avis)` : "réglage à faire",
      titre: "Il apprend seul, lecteur par lecteur",
      texte: [
        ap.lus ? `${pl(ap.lus, "article ouvert", "articles ouverts")} par vos lecteurs, chacun avec sa version` : `${pl(dests.length, "lecteur")}, chacun avec sa version`,
        ap.apprises ? `${pl(ap.apprises, "site découvert", "sites découverts")} et lu${ap.apprises > 1 ? "s" : ""} directement` : "recherches et sources ajustées d'après les résultats",
      ].filter(Boolean).join(", ") + ". Il s'affine à chaque édition, sans rien vous demander.",
    },
  ];
}

/** Ce que ça rapporte à ce client, sur 30 jours, avec l'hypothèse de calcul affichée. */
export async function rapportClient(tenantId: number, cfg: Cfg): Promise<Rapport> {
  const q = sql();
  const [ex, hist, tend] = await Promise.all([
    q`SELECT coalesce(sum(articles_collectes), 0)::int AS lus, count(*) FILTER (WHERE statut = 'succes')::int AS editions
      FROM executions WHERE tenant_id = ${tenantId} AND mode = 'reel' AND created_at > now() - interval '30 days'`,
    q`SELECT count(*) FILTER (WHERE proximite IS NOT NULL)::int AS proches, count(*) FILTER (WHERE impact_type = 'risque')::int AS risques,
        count(*) FILTER (WHERE impact_type = 'opportunite')::int AS opp
      FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`,
    q`SELECT count(*)::int AS n FROM tendances WHERE tenant_id = ${tenantId} AND detecte_le > now() - interval '30 days'`.catch(() => [{ n: 0 }]),
  ]) as [any[], any[], any[]];
  const lus = ex[0]?.lus ?? 0, h = hist[0] ?? {}, t = tend[0]?.n ?? 0;
  const lecteurs = ((cfg.destinataires ?? []) as Cfg[]).filter((x) => x.actif !== false).length || 1;
  const heures = Math.round((lus * MINUTES_PAR_ARTICLE * lecteurs) / 60);
  const nom: string = cfg.entreprise?.nom ?? "votre entreprise";
  return {
    titre: `Ce que ça rapporte à ${nom}`,
    points: [
      { chiffre: lus ? `≈ ${heures} h` : "Du temps", texte: lus ? `de tri évitées en 30 jours : ${lus} articles lus à la place de ${pl(lecteurs, "lecteur")}.` : "Le tri d'une veille manuelle disparaît dès les premières éditions." },
      { chiffre: String((h.risques ?? 0) + (h.proches ?? 0) + t), texte: `signal${(h.risques ?? 0) + (h.proches ?? 0) + t > 1 ? "s" : ""} d'avance : ` + ([h.risques ? pl(h.risques, "risque") : null, h.proches ? `${pl(h.proches, "signal", "signaux")} près de vos sites` : null, t ? pl(t, "tendance émergente", "tendances émergentes") : null].filter(Boolean).join(", ") || "risques, signaux près de vos sites et tendances émergentes") + "." },
      { chiffre: String(h.opp ?? 0), texte: `opportunité${(h.opp ?? 0) > 1 ? "s" : ""} signalée${(h.opp ?? 0) > 1 ? "s" : ""}, chacune avec l'enjeu pour ${nom} et l'action à mener.` },
    ],
    note: `Temps estimé à ${MINUTES_PAR_ARTICLE} minute de tri par article et par lecteur, hors lecture du bulletin.`,
  };
}
