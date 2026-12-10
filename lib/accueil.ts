/** Données de la page d'accueil du portail : les trois questions (pour tous) et le pilotage (droit « Peut modifier »). */
import { sql } from "./db";
import { aujourdhui, listeDossiers, recommandationsRecentes } from "./decision";
import { profils, seuils } from "./lectures";
import { recherches } from "./apprentissage";
import { vocabulaire } from "./couverture";
import {
  bruit, niveauDossier, parEquipe, phraseDossier, rendezVous, sansRepetition, titreParDefaut,
  type Niveau, type RendezVous, type Signal,
} from "./accueil-regles";

type Cfg = Record<string, any>;
type Ligne = Signal & { date_envoi: string; source: string | null; chiffre: string | null; chiffre_libelle: string | null };

export type Front = { nom: string; niveau: Niveau; cases: number; phrase: string };
export type Chiffre = { valeur: string; libelle: string; source: string | null; date: string; url: string | null };

export type Accueil = {
  titre: string;
  matin: { lus: number; retenus: number; date: string } | null;
  dossiers: { id: number; nom: string; etat: string | null; prochain: RendezVous | null }[];
  occasions: { n: number; moyennes: number };
  fronts: Front[];
  rendezVous: RendezVous[];
  sansDate: string[];
  chiffres: Chiffre[];
  nature: { opportunite: number; info: number; risque: number; forts: number; total: number };
};

export async function accueil(tenantId: number, periode: 7 | 30): Promise<Accueil> {
  const q = sql();
  const auj = aujourdhui();
  const [lignes30, ouverts, execs] = await Promise.all([
    q`SELECT titre, url, impact_type, impact_niveau, dossier_id::int AS dossier_id, date_envoi, source, chiffre, chiffre_libelle FROM historique
      WHERE tenant_id = ${tenantId} AND date_envoi > now() - interval '30 days' AND (destinataires IS NULL OR cardinality(destinataires) > 0)
      ORDER BY date_envoi DESC` as unknown as Promise<Ligne[]>,
    listeDossiers(tenantId, "ouvert"),
    q`SELECT created_at, articles_collectes, articles_retenus, details FROM executions
      WHERE tenant_id = ${tenantId} AND mode = 'reel' AND statut = 'succes' ORDER BY created_at DESC LIMIT 1` as unknown as Promise<{ created_at: string; articles_collectes: number | null; articles_retenus: number | null; details: Cfg | null }[]>,
  ]);
  const tous = sansRepetition(lignes30);
  const limite = Date.now() - periode * 864e5;
  const periodeArts = tous.filter((a) => new Date(a.date_envoi).getTime() > limite);

  const echeances = ouverts.flatMap((d) => (d.echeances ?? []).map((e) => ({ date: e.date, libelle: e.libelle, dossier: d.nom })));
  const rv = rendezVous(echeances, auj, 5);
  const dossiers = ouverts.map((d) => ({ id: Number(d.id), nom: d.nom, etat: d.etat, prochain: rendezVous(echeances.filter((e) => e.dossier === d.nom), auj, 1)[0] ?? null }))
    .sort((a, b) => (a.prochain?.date ?? "9999").localeCompare(b.prochain?.date ?? "9999") || a.nom.localeCompare(b.nom));

  const fronts: (Front & { ordre: number })[] = ouverts.map((d) => {
    const n = niveauDossier(periodeArts.filter((a) => a.dossier_id === Number(d.id)));
    return { nom: d.nom, niveau: n.niveau, cases: n.cases, phrase: phraseDossier(n, periode), ordre: n.cases * 100 + n.articles };
  }).sort((a, b) => b.ordre - a.ordre || a.nom.localeCompare(b.nom));

  const opps = periodeArts.filter((a) => a.impact_type === "opportunite");
  const vig = tous.filter((a) => a.impact_type === "risque");
  const chiffres: Chiffre[] = [];
  for (const a of tous) {
    if (!a.chiffre || chiffres.some((c) => c.valeur === a.chiffre)) continue;
    chiffres.push({ valeur: a.chiffre, libelle: a.chiffre_libelle ?? a.titre, source: a.source, date: String(a.date_envoi), url: a.url });
    if (chiffres.length >= 5) break;
  }

  const e0 = execs[0];
  const titreEcho = typeof e0?.details?.titre_du_jour === "string" && new Date(e0.created_at).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }) === auj ? e0.details.titre_du_jour.trim() : "";
  return {
    titre: titreEcho || titreParDefaut(fronts.filter((f) => f.niveau === "haute").map((f) => f.nom), rv[0] ?? null),
    matin: e0 ? { lus: e0.articles_collectes ?? 0, retenus: e0.articles_retenus ?? 0, date: e0.created_at } : null,
    dossiers,
    occasions: { n: opps.length, moyennes: opps.filter((a) => a.impact_niveau !== "faible").length },
    fronts,
    rendezVous: rv,
    sansDate: dossiers.filter((d) => !d.prochain).map((d) => d.nom),
    chiffres,
    nature: {
      opportunite: tous.filter((a) => a.impact_type === "opportunite").length,
      info: tous.filter((a) => a.impact_type !== "opportunite" && a.impact_type !== "risque").length,
      risque: vig.length, forts: vig.filter((a) => a.impact_niveau === "fort").length, total: tous.length,
    },
  };
}

export type Pilote = {
  editions: { date: string; lus: number; retenus: number }[];
  periode: { editions: number; lus: number; retenus: number; bruit: number | null };
  tri: { cle: string; n: number }[];
  triRetenus: number;
  lecteurs: { email: string; recus: number; ouverts: number; taux: number }[];
  clics: number | null;
  apprentissage: { productives: number; aReformuler: number; ralenties: number; total: number; termes: number; seuils: number };
  equipes: { equipe: string; n: number }[];
  recommandations: number;
};

/** Pilotage de la veille : ce qu'Echo a lu, retenu, envoyé et appris. Réservé aux comptes qui peuvent modifier. */
export async function pilote(tenantId: number, cfg: Cfg, periode: 7 | 30): Promise<Pilote> {
  const [execs, prof, rech, voc, sl, reco] = await Promise.all([
    sql()`SELECT created_at, articles_collectes, articles_retenus, details FROM executions
      WHERE tenant_id = ${tenantId} AND mode = 'reel' AND statut = 'succes' AND created_at > now() - interval '30 days'
      ORDER BY created_at DESC` as unknown as Promise<{ created_at: string; articles_collectes: number | null; articles_retenus: number | null; details: Cfg | null }[]>,
    profils(tenantId).catch(() => []),
    recherches(tenantId, cfg).catch(() => []),
    vocabulaire(tenantId, cfg).catch(() => []),
    seuils(tenantId, cfg).catch(() => []),
    recommandationsRecentes(tenantId).catch(() => []),
  ]);
  const limite = Date.now() - periode * 864e5;
  const dans = execs.filter((e) => new Date(e.created_at).getTime() > limite);
  const lus = dans.reduce((s, e) => s + (e.articles_collectes ?? 0), 0), retenus = dans.reduce((s, e) => s + (e.articles_retenus ?? 0), 0);
  const rejets = execs[0]?.details?.rejets;
  const tri = rejets && typeof rejets === "object" ? Object.entries(rejets as Record<string, unknown>).map(([cle, n]) => ({ cle, n: Number(n) || 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n) : [];
  const recus = prof.reduce((s, p) => s + p.recus, 0), ouverts = prof.reduce((s, p) => s + p.ouverts, 0);
  return {
    editions: execs.slice(0, 10).reverse().map((e) => ({ date: e.created_at, lus: e.articles_collectes ?? 0, retenus: e.articles_retenus ?? 0 })),
    periode: { editions: dans.length, lus, retenus, bruit: bruit(lus, retenus) },
    tri,
    triRetenus: execs[0]?.articles_retenus ?? 0,
    lecteurs: prof.map((p) => ({ email: p.email, recus: p.recus, ouverts: p.ouverts, taux: p.taux })).sort((a, b) => b.recus - a.recus),
    clics: recus ? Math.round((100 * ouverts) / recus) : null,
    apprentissage: {
      productives: rech.filter((r) => r.statut === "productive").length,
      aReformuler: rech.filter((r) => r.statut === "a_reformuler").length,
      ralenties: rech.filter((r) => r.statut === "peu_productive").length,
      total: rech.length,
      termes: voc.reduce((s, v) => s + v.termes.length, 0),
      seuils: sl.filter((x) => x.seuil !== x.base).length,
    },
    equipes: parEquipe(reco.map((r) => r.responsable)),
    recommandations: reco.length,
  };
}
