import { sql } from "./db";

type Cfg = Record<string, any>;

export type PointPitch = { ico: string; chiffre: string; unite?: string; titre: string; texte: string };

const JOURS: Record<string, string> = { lun: "lundi", mar: "mardi", mer: "mercredi", jeu: "jeudi", ven: "vendredi", sam: "samedi", dim: "dimanche" };
const pl = (n: number, s: string, p = s + "s") => `${n} ${n > 1 ? p : s}`;

/** Les cinq arguments d'Echo, version générique (page maître). Chiffres fixes et vérifiables dans le produit. */
export function pitchGenerique(): PointPitch[] {
  return [
    { ico: "⏰", chiffre: "0", unite: "action à lancer", titre: "Une veille qui tourne sans vous", texte: "Un bulletin avant 8 h, du lundi au vendredi. Les jours sans nouveauté, pas de mail : le silence est une information." },
    { ico: "🎯", chiffre: "1 à 5", unite: "note par article", titre: "Le bruit filtré, selon vos critères", texte: "Les alertes trouvent des mots ; Echo note chaque article sur ce qui compte pour vous et écarte homonymes et communiqués vides." },
    { ico: "📍", chiffre: "100 %", unite: "de votre contexte", titre: "Il connaît votre entreprise", texte: "Sites, concurrents, marques, projets : une info nationale devient « près de votre centre de… »." },
    { ico: "💡", chiffre: "3 à 5", unite: "lignes à lire", titre: "Ce que ça change, et quoi faire", texte: "Chaque article : opportunité ou risque, l'enjeu pour vous, une action. L'essentiel du jour se lit en une minute." },
    { ico: "🧠", chiffre: "2", unite: "clics pour l'ajuster", titre: "Mémoire et apprentissage", texte: "Pas de répétition, dossiers suivis d'une édition à l'autre, point de la semaine le vendredi, Utile / Hors sujet pour affiner, chacun sa version." },
  ];
}

/** Les cinq mêmes arguments, chiffrés avec les données réelles d'un client (configuration publiée + 30 derniers jours). */
export async function pitchClient(tenantId: number, cfg: Cfg): Promise<PointPitch[]> {
  const q = sql();
  const [ex, hist, avis, act, dos] = await Promise.all([
    q`SELECT count(*) FILTER (WHERE statut = 'succes')::int AS envoyees, count(*) FILTER (WHERE statut = 'rien_a_envoyer')::int AS vides,
        coalesce(sum(articles_collectes), 0)::int AS collectes, coalesce(sum(articles_retenus), 0)::int AS retenus
      FROM executions WHERE tenant_id = ${tenantId} AND mode = 'reel' AND created_at > now() - interval '30 days'`,
    q`SELECT count(*)::int AS n, count(*) FILTER (WHERE impact_type = 'opportunite')::int AS opp, count(*) FILTER (WHERE impact_type = 'risque')::int AS risques,
        count(*) FILTER (WHERE proximite IS NOT NULL)::int AS proches, count(*) FILTER (WHERE confirmations >= 2)::int AS confirmes
      FROM historique WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days'`,
    q`SELECT count(*) FILTER (WHERE valeur = 'utile')::int AS u, count(*) FILTER (WHERE valeur = 'hors_sujet')::int AS h FROM avis WHERE tenant_id = ${tenantId} AND updated_at > now() - interval '30 days'`,
    q`SELECT count(*)::int AS n, count(*) FILTER (WHERE statut = 'faite')::int AS faites FROM actions WHERE tenant_id = ${tenantId}`,
    q`SELECT count(*) FILTER (WHERE statut = 'ouvert')::int AS ouverts FROM dossiers WHERE tenant_id = ${tenantId}`,
  ]) as [any[], any[], any[], any[], any[]];
  const e = ex[0] ?? {}, h = hist[0] ?? {}, a = avis[0] ?? {}, ac = act[0] ?? {}, d = dos[0] ?? {};

  const nom: string = cfg.entreprise?.nom ?? "votre entreprise";
  const p = cfg.planning ?? {};
  const jours: string[] = p.jours ?? ["lun", "mar", "mer", "jeu", "ven"];
  const joursTxt = jours.length === 5 && jours.join() === "lun,mar,mer,jeu,ven" ? "du lundi au vendredi" : jours.map((j) => JOURS[j] ?? j).join(", ");
  const themes: Cfg[] = (cfg.themes ?? []).filter((t: Cfg) => t.actif !== false);
  const flux = new Set(themes.flatMap((t: Cfg) => t.sources_rss ?? [])).size;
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
      texte: [sites ? `${pl(sites, "implantation")}` : null, concurrents ? `${pl(concurrents, "concurrent nommé", "concurrents nommés")}` : null, `${pl(themes.length, "thème")}`, flux ? `${pl(flux, "flux")} lus chaque matin` : null, marques ? "contexte d'entreprise" : null]
        .filter(Boolean).join(", ") + `. ${h.proches ? `${pl(h.proches, "signal", "signaux")} rapproché${h.proches > 1 ? "s" : ""} d'un de vos sites en 30 jours.` : "Une info nationale devient une info locale."}`,
    },
    {
      ico: "💡", chiffre: String(h.n ?? 0), unite: `article${h.n > 1 ? "s" : ""} envoyé${h.n > 1 ? "s" : ""} en 30 jours`,
      titre: "Ce que ça change, et quoi faire",
      texte: `${h.opp ? `${pl(h.opp, "opportunité")}` : "0 opportunité"}, ${h.risques ? `${pl(h.risques, "risque")}` : "0 risque"}, chacun avec l'enjeu pour ${nom} et une action. ${ac.n ? `${pl(ac.n, "décision proposée", "décisions proposées")}, ${ac.faites} faite${ac.faites > 1 ? "s" : ""}.` : "L'essentiel du jour se lit en une minute."}`,
    },
    {
      ico: "🧠", chiffre: tauxUtile !== null ? `${tauxUtile} %` : String(dests.length), unite: tauxUtile !== null ? `jugé utile (${nAvis} avis)` : `lecteur${dests.length > 1 ? "s" : ""}, ${formats} format${formats > 1 ? "s" : ""}`,
      titre: "Mémoire et apprentissage",
      texte: `Aucun sujet repris avant ${antiRep} jours, ${d.ouverts ? `${pl(d.ouverts, "dossier suivi", "dossiers suivis")}` : "dossiers suivis d'une édition à l'autre"}, ${p.jour_recap && p.jour_recap !== "non" ? `point de la semaine le ${JOURS[p.jour_recap] ?? p.jour_recap}` : "point de la semaine"}, ${h.confirmes ? `${pl(h.confirmes, "signal confirmé", "signaux confirmés")} par plusieurs sources, ` : ""}Utile / Hors sujet pour affiner.`,
    },
  ];
}
