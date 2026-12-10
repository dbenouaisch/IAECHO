import { z } from "zod";
import { sansDoublons } from "./doublons";
import type { createMcpHandler } from "mcp-handler";
import { sql } from "./db";
import type { Tenant } from "./tenants";
import { creerLiens, recents, statsParTheme, preferences } from "./avis";
import { publishDraft, saveWorking, working } from "./config";
import { resoudre } from "./references";
import { alias, convertir, vue } from "./themes";
import { lireFlux, lirePages } from "./flux";
import { rendreMail } from "./mail";
import { cibleEnCours, effacerCible, fichesEnCours } from "./routine";
import { profils as profilsLecture, seuils as seuilsAppris } from "./lectures";
import { decouvrir, fluxALire, noterLecture, qualites, domaine, recherches as bilanRecherches } from "./apprentissage";
import { aVerifier, couverture, marquerVerifies, vocabulaire, DELAI } from "./couverture";
import { decouvrirFlux } from "./flux";
import { dejaEnvoyes, prefiltrer, vocabulaireClient, type Ecarte } from "./prefiltre";
import { verifierOrganismes } from "./empreintes";
import { surveillerPrimaires } from "./primaires";
import { enregistrerComposition, reprendreEdition, confirmerReprise } from "./reprise";
import { completerVeille } from "./completer";
import { envoyerMail, lireEnvoi } from "./envoi";
import { adressesPreparation, refusPreparation } from "./preparation";
import { cleDe } from "./emergence";
import { aSignaler, etat as etatMemoire, marquerEmises, memoriser, noterAnalyses, phrase, LIBELLE } from "./emergence";
import { PORTAIL_DEFAUT, proposerSuggestion } from "./consignes";
import { aujourdhuiParis, dateLisible, jourDe } from "./planning";
import { articlesArchives, confirmerRattrapage, periodeLecteur, planDuJour } from "./rattrapage";
import { ajouterActions, recommandationsRecentes, RAPPEL, listeActions, listeDossiers, majDossier, themesDossiers, etapes as etapesDossier, prochainesEcheances, agenda as agendaDossiers, quand } from "./decision";

type McpServer = Parameters<Parameters<typeof createMcpHandler>[0]>[0];

const text = (data: unknown) => ({
  // JSON compact : les réponses du connecteur sont lues par Claude à chaque édition, l'indentation ne fait que coûter.
  content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data) }],
});

const article = z.object({
  theme: z.string().describe("Thème du mail sous lequel l'article a été placé"),
  titre: z.string(),
  url: z.string().optional(),
  source: z.string().optional(),
  score: z.number().int().min(1).max(5).optional(),
  impact_type: z.enum(["opportunite", "info", "risque"]).optional(),
  impact_niveau: z.enum(["fort", "moyen", "faible"]).optional(),
  resume: z.string().optional(),
  pour_entreprise: z.string().optional().describe("Ce que ça change pour l'entreprise (1 phrase) : archivé pour le rattrapage des lecteurs non quotidiens"),
  sources: z.array(z.object({ source: z.string(), url: z.string().optional() })).max(10).optional().describe("Toutes les sources qui rapportent ce fait (signal multi-sources)"),
  confirmations: z.number().int().min(1).max(10).optional().describe("Nombre de sources indépendantes qui confirment le fait"),
  dossier: z.string().optional().describe("Nom du dossier suivi auquel ce signal se rattache"),
  chiffre: z.string().max(24).optional().describe("Chiffre clé PUBLIC de l'article, tel qu'il s'affichera sur le portail : « −40 € », « 3,6 % », « ≈ 500 ». Seulement s'il est écrit dans la source ; jamais un chiffre interne de l'entreprise, jamais une estimation. À omettre si l'article n'a pas de chiffre marquant."),
  chiffre_libelle: z.string().max(110).optional().describe("Ce que mesure `chiffre`, en une ligne courte et neutre : « par oreille pris en charge en moins par l'Assurance maladie »."),
  proximite: z.string().optional().describe("Implantation du client concernée, ex. « centre de Boulogne-Billancourt (92) »"),
});

const entreeMail = z.object({
  mode: z.enum(["test", "reel"]),
  destinataire_email: z.string().email(),
  prenom: z.string().optional(),
  essentiel: z.array(z.object({
    sujet: z.string().optional().describe("2 à 5 mots. Celui du premier point est ajouté à l'objet du mail."),
    texte: z.string().describe("Le fait, en une phrase, chiffré si possible. Sans action."),
    change: z.string().optional().describe("« Ce que ça change » pour l'entreprise et pour le rôle du lecteur, en une phrase. Sans action : l'action va dans `decisions`."),
    impact: z.string().optional().describe("opportunite | info | risque"),
    source: z.string().optional().describe("Nom de la source, ex. « LCP »"),
    url: z.string().optional().describe("Adresse de l'article du jour dont ce point parle (la même que dans `articles`) : sa fiche ne redit alors pas l'enjeu. Sinon, adresse de la source."),
    dossier: z.string().optional().describe("Nom exact du dossier suivi dont ce point parle : sa ligne « Ça avance » n'est alors pas affichée."),
  })).max(8).default([]).describe("« L'essentiel du jour » : 3 points au plus pour un dirigeant, le plus important d'abord. Chaque point dit le fait puis ce qu'il change, jamais l'action."),
  articles: z.array(z.object({
    theme: z.string().describe("Nom du thème (tel que dans la configuration)"),
    titre: z.string(),
    url: z.string().optional(),
    source: z.string().optional(),
    date: z.string().optional().describe("Date lisible, ex. « 20 novembre »"),
    score: z.number().int().min(1).max(5).optional(),
    impact_type: z.enum(["opportunite", "info", "risque"]).optional(),
    impact_niveau: z.enum(["fort", "moyen", "faible"]).optional(),
    resume: z.string().optional().describe("2 à 3 phrases"),
    pour_entreprise: z.string().optional().describe("Ce que ça change pour l'entreprise (1 phrase)"),
    action: z.string().optional().describe("Action suggérée courte, écrite pour le rôle du destinataire quand il est renseigné (vide si ce rôle n'a rien à faire). Avec un rôle, la fiche affiche cette action, sauf si elle est déjà dans `decisions` (même `url`) ; les articles sans action passent dans « Panorama du secteur »."),
    confirmations: z.number().int().min(1).max(10).optional().describe("Nombre de sources qui confirment"),
    proximite: z.string().optional().describe("Implantation concernée, ex. « centre de Boulogne-Billancourt »"),
    dossier: z.string().optional().describe("Dossier suivi auquel le signal se rattache"),
  })).max(40).default([]),
  rattrapage: z.array(z.object({
    id: z.number().int().describe("Identifiant de l'article dans planning_du_jour.rattrapage.articles"),
    score: z.number().int().min(1).max(5).optional().describe("Note pour ce lecteur, seulement si elle diffère de la note archivée"),
    action: z.string().optional().describe("Action suggérée pour le rôle de ce lecteur (vide si rien à faire)"),
  })).max(40).optional().describe("Lecteur non quotidien : articles déjà analysés les jours où il n'était pas servi, passés par identifiant (rattrapage.ids de sa fiche). Le serveur reprend titre, lien, source, résumé et enjeu dans l'archive : ne pas les recopier dans `articles`."),
  decisions: z.array(z.object({ titre: z.string().describe("L'action, à l'impératif, sans redire le fait"), responsable: z.string().optional().describe("Qui : un rôle (Direction, Réseau, DAF…)"), echeance: z.string().optional().describe("Pour quand : date lisible, ex. « avant le 28 janvier »"), enjeu: z.string().optional().describe("Non affiché : l'enjeu est dans l'essentiel ou dans la fiche"), url: z.string().optional().describe("Adresse de l'article du jour concerné (la même que dans `articles`) : sa fiche ne redit alors pas l'action") })).max(6).optional().describe("« Décisions attendues », juste après l'essentiel : les actions de CE lecteur (son rôle), 3 au plus, la plus importante d'abord. Seul endroit du mail où l'action est en tête."),
  dossiers: z.array(z.object({ nom: z.string(), etat: z.string(), echeance: z.string().optional() })).max(8).optional().describe("Jour du récap : état des dossiers suivis"),
  suivis: z.array(z.object({
    dossier: z.string().describe("Nom exact du dossier suivi"),
    fait: z.string().describe("Le fait nouveau, en une phrase, sans redire le contexte"),
    url: z.string().optional(), source: z.string().optional(), date: z.string().optional().describe("Date lisible, ex. « 27 novembre »"),
  })).max(8).optional().describe("« Ça avance » : la suite d'un dossier déjà suivi qui n'est pas un tournant (calendrier, réactions, précisions). Une ligne au lieu d'une carte d'article. Un tournant (vote, publication au JO, décision, clôture, changement d'impact) reste un article."),
  recap: z.object({ tendances: z.array(z.string()).optional(), echeances: z.array(z.string()).optional() }).optional(),
  tendances_analyses: z.array(z.object({ nom: z.string(), analyse: z.string() })).max(5).optional().describe("Une phrase d'analyse par tendance émergente signalée dans echo_lire_configuration (tendances_emergentes.a_signaler)"),
  rien_de_nouveau: z.string().optional().describe("Texte affiché si aucun article (mail « rien de nouveau »)"),
  chiffres_test: z.string().optional().describe("Mode test : collectés, retenus, écartés par raison"),
});
type EntreeMail = z.infer<typeof entreeMail>;

/** Outils exposés au connecteur Claude. Chaque appel est limité au client du jeton. */
export function registerTools(server: McpServer, tenant: Tenant) {
  server.registerTool(
    "echo_lire_configuration",
    {
      title: "Lire la configuration publiée",
      description:
        "Renvoie la configuration publiée de l'agent de veille de ce client : entreprise, identité du mail, planning, collecte, analyse, thèmes (sections du mail) avec leurs recherches web, sources (flux RSS), destinataires et consignes. À appeler au début de chaque édition.",
      inputSchema: z.object({}),
    },
    async () => {
      const rows = (await sql()`SELECT version, data, created_at FROM configs
        WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as {
        version: number;
        data: unknown;
        created_at: string;
      }[];
      if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
      const maintenant = new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "full", timeStyle: "short" });
      const fiches = await fichesEnCours(tenant.id);
      const cible = fiches ? fiches.map((f) => f.email) : null;
      // Envoi immédiat : ce que chaque destinataire visé a déjà reçu aujourd'hui (heure de Paris), pour que la déduplication se fasse par lecteur et non globalement.
      let recuAujourdhui: Record<string, number> | null = null;
      if (cible?.length) {
        const rows2 = (await sql()`SELECT d AS email, count(*)::int AS n FROM historique h, unnest(h.destinataires) AS d
          WHERE h.tenant_id = ${tenant.id} AND h.date_envoi >= date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'
          GROUP BY d`) as { email: string; n: number }[];
        recuAujourdhui = Object.fromEntries(cible.map((e) => [e, rows2.find((r) => r.email.toLowerCase() === e)?.n ?? 0]));
      }
      const donnees = resoudre(rows[0].data as Record<string, unknown>) as Record<string, unknown>;
      const [tendances, mem] = await Promise.all([aSignaler(tenant.id, rows[0].data as Record<string, any>), etatMemoire(tenant.id).catch(() => null)]);
      const sujetsConnus = ((await sql()`SELECT min(s) AS s, count(*)::int AS n FROM collecte, unnest(sujets) AS s WHERE tenant_id = ${tenant.id} AND date > now() - interval '90 days' GROUP BY lower(s) ORDER BY n DESC LIMIT 40`.catch(() => [])) as { s: string }[]).map((x) => x.s);
      const sansRien = recuAujourdhui ? Object.entries(recuAujourdhui).filter(([, n]) => !n).map(([e]) => e) : [];
      // Planning par destinataire : hors envoi immédiat, seuls les lecteurs prévus aujourd'hui sont rendus, avec leur rattrapage.
      const plan = fiches ? null : await planDuJour(tenant.id, rows[0].data as Record<string, any>, aujourdhuiParis()).catch((e) => { console.error("planDuJour", e); return null; });
      const derniereCollecte = plan ? ((await sql()`SELECT round(extract(epoch FROM now() - max(created_at)) / 3600)::int AS h FROM executions
        WHERE tenant_id = ${tenant.id} AND mode = 'reel' AND coalesce(articles_collectes, 0) > 0`.catch(() => [])) as { h: number | null }[])[0]?.h ?? null : null;
      const lecteursDuPlan = plan ? plan.servis.map((s) => {
        const pub = ((donnees.destinataires as Record<string, unknown>[]) ?? []).find((d) => String(d.email || "").trim().toLowerCase() === String(s.email || "").trim().toLowerCase());
        const { planning: _p, ...fiche } = { ...(pub ?? s) } as Record<string, unknown>;
        return { ...fiche, recap_aujourdhui: s.recap_aujourdhui, groupe_essentiel: s.groupe_essentiel, ...(s.rattrapage ? { rattrapage: { depuis: dateLisible(s.rattrapage.depuis), ids: s.rattrapage.ids } } : {}) };
      }) : null;
      const envoi = await lireEnvoi(tenant.id).catch(() => null);
      return text({
        client: tenant.nom, slug: tenant.slug, version: rows[0].version, publiee_le: rows[0].created_at, maintenant_paris: maintenant,
        ...(adressesPreparation().length ? { preparation: { adresses_autorisees: adressesPreparation(), consigne: "Serveur en préparation (essai en parallèle de l'ancien serveur) : ne composer et n'envoyer qu'aux adresses autorisées, en traitant chacune comme un destinataire de la configuration ; ignorer les autres destinataires sans les signaler comme une erreur." } } : {}),
        envoi_mail: envoi?.actif
          ? { par: "serveur", consigne: "Envoi par le serveur Echo : pour chaque destinataire, appeler echo_envoyer_mail (mêmes paramètres que echo_composer_mail). Ne pas utiliser Gmail, sauf pour les destinataires que l'outil renvoie en repli (envoye = false, avec objet / html / texte)." }
          : { par: "claude", consigne: "Pour chaque destinataire : echo_composer_mail, puis Gmail send_message avec objet / html / texte tels quels." },
        collecte_conseillee: "1) Sources : appeler une fois echo_lire_flux, qui lit tous les flux de `sources` (jamais WebFetch) ; classer chaque article dans le thème qui lui correspond le mieux ; pour une source au filtre « pertinent », ne garder que les articles en rapport avec une recherche d'un thème. 2) Recherches : pour chaque thème actif, chaque recherche active de `themes[].recherches` donne lieu à une recherche web avec ses mots-clés et ses précisions (priorité haute d'abord, dans la limite du budget) ; ses mots à exclure s'appliquent à ses résultats. 3) Un article porte le nom du THÈME (section du mail), pas celui de la recherche. Pour dater ou résumer un résultat de recherche web, utiliser echo_lire_pages.",
        memoire: "Dossiers suivis : echo_lire_dossiers. Recommandations déjà faites (à ne pas répéter) : echo_lire_actions. Après l'envoi : echo_maj_dossier pour chaque dossier qui a bougé, echo_proposer_actions pour mémoriser les actions recommandées dans le bulletin.",
        portail: {
          principe: "L'accueil du portail est lu par tous les employés. En mode réel, à chaque édition envoyée : donner `chiffre` et `chiffre_libelle` aux articles qui ont un chiffre public marquant (echo_archiver_envoi), et écrire `titre_du_jour` (echo_journaliser_execution). Sans effet sur le mail.",
          consigne: String((rows[0].data as Record<string, any>)?.consignes?.portail ?? "").trim() || PORTAIL_DEFAUT,
        },
        ...(cible ? { envoi_immediat: {
          destinataires: cible,
          deja_recu_aujourdhui: recuAujourdhui,
          reprise_possible: sansRien.length ? sansRien : undefined,
          consigne: (sansRien.length ? `Pour ${sansRien.join(", ")}, qui n'a encore rien reçu aujourd'hui : utiliser echo_reprendre_edition (édition du jour reprise telle quelle, sans collecte ni analyse), envoyer, puis confirmer. Si l'outil répond qu'il n'y a pas d'édition à reprendre, faire l'édition complète pour lui. ` : "") + "Envoi immédiat demandé depuis la console : n'envoyer qu'à ces destinataires (la liste des destinataires ci-dessous est déjà limitée à eux). La déduplication se fait PAR DESTINATAIRE : un article déjà envoyé aujourd'hui à d'autres lecteurs mais pas à l'un d'eux est nouveau pour lui."
            + (sansRien.length ? ` ${sansRien.join(", ")} n'a encore rien reçu aujourd'hui : lui envoyer l'édition du jour complète (articles du jour déjà parus dans l'historique, destinés à d'autres, plus les nouveautés), jamais « rien à envoyer » pour ce motif.` : ""),
        } } : {}),
        ...(plan ? { planning_du_jour: {
          date: plan.date, jour: jourDe(plan.date),
          rien_a_servir: plan.servis.length === 0,
          lecteurs_servis: plan.servis.length,
          heures_depuis_derniere_collecte: derniereCollecte ?? undefined,
          lecteurs_non_servis: plan.nonServis.length ? plan.nonServis.map((d) => ({ nom: d.nom, prochain_envoi: d.prochain_envoi })) : undefined,
          consigne: "Chaque lecteur a ses jours de réception. En mode réel, `configuration.destinataires` ne contient que les lecteurs à servir aujourd'hui : ne noter, rédiger, composer et envoyer que pour eux. Si `rien_a_servir` : journaliser `rien_a_envoyer` (« aucun lecteur prévu aujourd'hui ») et s'arrêter sans collecter. Sinon la collecte et l'analyse restent complètes, sur tous les thèmes actifs. Un article retenu (note de base au moins égale au seuil de son thème) qui ne part chez aucun lecteur aujourd'hui est mis EN RÉSERVE : echo_archiver_envoi avec `destinataires` = [] ; les lecteurs concernés le recevront à leur prochain envoi, sans nouvelle analyse. Les lecteurs qui ont le même `groupe_essentiel` reçoivent le même essentiel : le rédiger une seule fois. `recap_aujourdhui` = ce lecteur reçoit « La semaine en bref » aujourd'hui.",
          ...(plan.articles.length ? { rattrapage: {
            articles: plan.articles,
            consigne: "Articles déjà analysés et archivés les jours où certains lecteurs n'étaient pas servis. Ne pas les réanalyser, ne pas rouvrir leurs pages, ne pas les recopier. Pour chaque lecteur qui a `rattrapage.ids` : passer à echo_composer_mail `rattrapage` = [{ id, action }] (action = celle de son rôle, vide si ce rôle n'a rien à faire ou si l'échéance citée est passée ; `score` seulement si ses retours changent la note), en plus de ses articles du jour dans `articles`. Retirer un id quand un article du jour rapporte le même fait avec une suite. Son essentiel couvre toute la période depuis `rattrapage.depuis`. Après l'envoi : echo_archiver_envoi avec ses adresses et `rattrapage_ids` = les id envoyés.",
          } } : {}),
        } } : {}),
        tendances_emergentes: {
          principe: "Echo retient tout ce qui est lu (flux et pages automatiquement). Après les recherches web, appeler echo_memoriser_collecte avec TOUS les résultats lus, même écartés, et pour chacun 1 ou 2 `sujets` (étiquette courte et stable du fait de fond : reprendre une étiquette de `sujets_connus` quand elle convient).",
          memoire: mem ? (mem.pret ? `${mem.articles} articles en mémoire` : `apprentissage en cours, premières tendances dans ${mem.reste} jour(s)`) : "indisponible",
          sujets_connus: sujetsConnus,
          a_signaler: tendances.map((t) => ({ nom: t.nom, type: t.type, constat: phrase(t), villes_du_client_citees: t.villes, articles: t.articles })),
          consigne: tendances.length ? "Le bloc « Tendances émergentes » est ajouté au mail par le serveur. Pour chaque tendance, relire les articles et passer à echo_composer_mail `tendances_analyses` = [{ nom, analyse }] : une phrase qui dit ce que ces articles montrent ensemble et ce que cela change pour l'entreprise. Ne rien affirmer que les articles ne disent pas ; si l'addition ne montre rien de réel (homonymie, même dépêche reprise), écrire une analyse qui le dit en une phrase." : "Aucune tendance à signaler aujourd'hui.",
        },
        apprentissage: await (async () => {
          const [rch, sl] = await Promise.all([bilanRecherches(tenant.id, rows[0].data as Record<string, any>).catch(() => []), seuilsAppris(tenant.id, rows[0].data as Record<string, any>).catch(() => [])]);
          return {
            principe: "Réglages appris automatiquement à partir des éditions passées et des lectures. Ils complètent la configuration sans la modifier.",
            seuils_par_theme: Object.fromEntries(sl.filter((x) => x.seuil !== x.base).map((x) => [x.theme, { seuil: x.seuil, raison: x.raison }])),
            vocabulaire_appris: await vocabulaire(tenant.id, rows[0].data as Record<string, any>).catch(() => []),
            consigne_vocabulaire: "Termes fréquents dans les articles déjà envoyés d'un thème et absents de ses mots-clés : les utiliser pour varier les requêtes de ses recherches (une requête sur deux).",
            consigne_seuils: "Pour un thème présent dans `seuils_par_theme`, utiliser ce seuil à la place de `analyse.score_min`. Les autres thèmes gardent `analyse.score_min`.",
            recherches: rch.filter((r) => r.statut !== "apprentissage" || r.requete_efficace || r.exclusions_probables.length).map((r) => ({ recherche: r.nom, theme: r.theme, statut: r.statut, editions: r.editions, retenus: r.retenus, requete_efficace: r.requete_efficace, exclusions_probables: r.exclusions_probables, conseil: r.conseil })),
            consigne_recherches: "Pour chaque recherche listée : suivre son `conseil` ; partir de `requete_efficace` quand elle existe ; `peu_productive` = ne la lancer que les jours pairs du mois ; `a_reformuler` = changer de formulation ; `exclusions_probables` = mots qui n'ont amené que des résultats écartés : écarter un résultat qui les contient sauf s'il est clairement pertinent. Le budget libéré va aux recherches `productive` de priorité haute.",
          };
        })(),
        couverture: await (async () => {
          const c = await couverture(tenant.id, rows[0].data as Record<string, any>).catch(() => []);
          if (!c.length) return undefined;
          const max = Number((rows[0].data as Record<string, any>)?.collecte?.couverture_max) || 4;
          return {
            principe: `Organismes à surveiller du dossier d'entreprise. Un organisme sans flux et sans contenu lu depuis ${DELAI.haute} jours (importance haute) ou ${DELAI.normale} jours (normale) est à vérifier.`,
            a_verifier: aVerifier(c, max).map((x) => ({ nom: x.nom, site: x.site, categorie: x.categorie, importance: x.importance, dernier_contenu_il_y_a_jours: x.jours })),
            consigne: "D'abord appeler echo_verifier_organismes (contrôle sans IA par empreinte de page) : il dit quels organismes n'ont rien de nouveau (pas de recherche), lesquels ont de nouveaux liens (candidats) et lesquels restent à chercher. Pour chaque organisme resté `a_chercher` : UNE recherche web ciblée (son nom + le sujet du client, + « communiqué », « publication » ou le mois en cours), en plus du budget des thèmes. Un résultat jamais rencontré et publié depuis moins de 14 jours compte comme nouveau. Puis passer leurs noms dans `organismes_verifies` de echo_memoriser_collecte, même si rien n'a été trouvé.",
            couverts: c.filter((x) => !x.a_verifier).length, total: c.length,
          };
        })(),
        references: "Les consignes et les thèmes sont déjà complétés à partir du dossier d'entreprise (concurrents, fournisseurs, partenaires, implantations) : utiliser les mots-clés et les textes tels quels.",
        configuration: fiches ? { ...donnees, destinataires: fiches.map((f) => {
          const pub = ((donnees.destinataires as Record<string, unknown>[]) ?? []).find((d) => String(d.email || "").trim().toLowerCase() === f.email);
          return { ...(pub ?? {}), ...f, actif: true };
        }) } : lecteursDuPlan ? { ...donnees, destinataires: lecteursDuPlan } : donnees,
      });
    },
  );

  server.registerTool(
    "echo_lire_historique",
    {
      title: "Lire l'historique des envois",
      description:
        "Renvoie les articles déjà envoyés en édition réelle sur les N derniers jours (titre, URL, thème, date). Sert à ne pas renvoyer deux fois le même sujet.",
      inputSchema: z.object({ jours: z.number().int().min(1).max(60).default(7) }),
    },
    async ({ jours }) => {
      const rows = (await sql()`SELECT date_envoi, theme, titre, url, source, destinataires, score, impact_type, impact_niveau, resume, proximite, dossier_id FROM historique
        WHERE tenant_id = ${tenant.id} AND date_envoi > now() - make_interval(days => ${jours})
        ORDER BY date_envoi DESC LIMIT 500`) as Record<string, unknown>[];
      return text({ jours, nombre: rows.length, note: "destinataires = adresses qui ont reçu l'article (liste vide = article en réserve, déjà analysé, pas encore envoyé). Un article archivé AUJOURD'HUI reste nouveau pour un lecteur absent de cette liste. Un article archivé un jour précédent ne se réanalyse pas : les lecteurs qui ne l'ont pas reçu l'ont par le rattrapage (planning_du_jour.rattrapage de echo_lire_configuration).", articles: rows });
    },
  );

  server.registerTool(
    "echo_archiver_envoi",
    {
      title: "Archiver une édition envoyée",
      description:
        "Archive les articles d'une édition RÉELLE après l'envoi des mails. En mode test, rien n'est archivé (les articles pourront repartir à l'édition suivante). Avec `destinataires` = [] : mise en réserve d'articles retenus dont aucun lecteur n'est servi aujourd'hui. Avec `rattrapage_ids` : inscrit les destinataires sur des articles de l'archive qu'ils viennent de recevoir en rattrapage.",
      inputSchema: z.object({
        mode: z.enum(["test", "reel"]),
        destinataires: z.array(z.string()).describe("Adresses qui ont reçu le mail (liste vide = mise en réserve)"),
        articles: z.array(article).max(200).default([]),
        rattrapage_ids: z.array(z.number().int()).max(200).optional().describe("Identifiants des articles de rattrapage réellement envoyés à ces destinataires"),
      }),
    },
    async ({ mode, destinataires, articles, rattrapage_ids }) => {
      if (mode === "test") return text({ archive: false, raison: "Mode test : rien n'est archivé." });
      const q = sql();
      destinataires = [...new Set(destinataires.map((d) => d.trim().toLowerCase()).filter(Boolean))];
      const rattrapes = rattrapage_ids?.length && destinataires.length ? await confirmerRattrapage(tenant.id, destinataires, rattrapage_ids) : 0;
      articles = sansDoublons(articles).articles;
      for (const a of articles) {
        let dossierId: number | null = null;
        if (a.dossier) {
          const d = (await q`SELECT id FROM dossiers WHERE tenant_id = ${tenant.id} AND lower(nom) = lower(${a.dossier.trim()})`) as { id: number }[];
          dossierId = d[0]?.id ?? null;
        }
        await q`INSERT INTO historique (tenant_id, theme, titre, url, source, score, impact_type, impact_niveau, resume, pour_entreprise, destinataires, sources, confirmations, dossier_id, proximite, chiffre, chiffre_libelle)
          VALUES (${tenant.id}, ${a.theme}, ${a.titre}, ${a.url ?? null}, ${a.source ?? null}, ${a.score ?? null},
                  ${a.impact_type ?? null}, ${a.impact_niveau ?? null}, ${a.resume ?? null}, ${a.pour_entreprise ?? null}, ${destinataires},
                  ${a.sources ? JSON.stringify(a.sources) : null}::jsonb, ${a.confirmations ?? (a.sources?.length || null)}, ${dossierId}, ${a.proximite ?? null},
                  ${a.chiffre?.trim() || null}, ${a.chiffre?.trim() ? a.chiffre_libelle?.trim() || null : null})`;
      }
      await marquerEmises(tenant.id);
      // Apprentissage des sources : un site qui fournit régulièrement des articles envoyés devient une source lue directement.
      const conf = (await q`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
      const decouvertes = conf.length ? await Promise.race([decouvrir(tenant.id, conf[0].data), new Promise<[]>((r) => setTimeout(() => r([]), 12000))]).catch(() => []) : [];
      return text({ archive: true, articles: articles.length, ...(destinataires.length ? {} : { en_reserve: true }), ...(rattrapage_ids?.length ? { rattrapage_inscrit: rattrapes } : {}), ...(decouvertes.length ? { sources_testees: decouvertes } : {}) });
    },
  );

  server.registerTool(
    "echo_journaliser_execution",
    {
      title: "Enregistrer le compte rendu d'une exécution",
      description:
        "Enregistre le compte rendu d'une exécution, réussie ou non : chiffres de la collecte au mail, résumé, erreur éventuelle, et détails (par exemple les articles écartés et pourquoi). À appeler à la fin de chaque exécution, même en cas d'échec.",
      inputSchema: z.object({
        mode: z.enum(["test", "reel"]),
        statut: z.enum(["succes", "echec", "rien_a_envoyer"]),
        articles_collectes: z.number().int().min(0).optional(),
        articles_retenus: z.number().int().min(0).optional(),
        mails_envoyes: z.number().int().min(0).optional(),
        duree_secondes: z.number().int().min(0).optional(),
        resume: z.string().optional(),
        erreur: z.string().optional(),
        details: z.record(z.string(), z.unknown()).optional(),
        titre_du_jour: z.string().max(170).optional().describe("Mode réel avec envoi : le titre du jour du portail, lu par tous les employés. Une phrase positive et factuelle (ce que le réseau sait avant les autres, le prochain rendez-vous), tirée des articles du jour. Sans chiffre interne, sans consigne, sans nom de personne."),
      }),
    },
    async (e) => {
      await effacerCible(tenant.id);
      const titre = e.mode === "reel" ? e.titre_du_jour?.trim() : "";
      const details = titre ? { ...(e.details ?? {}), titre_du_jour: titre } : e.details;
      const rows = (await sql()`INSERT INTO executions (tenant_id, mode, statut, articles_collectes, articles_retenus, mails_envoyes, duree_secondes, resume, erreur, details)
        VALUES (${tenant.id}, ${e.mode}, ${e.statut}, ${e.articles_collectes ?? null}, ${e.articles_retenus ?? null},
                ${e.mails_envoyes ?? null}, ${e.duree_secondes ?? null}, ${e.resume ?? null}, ${e.erreur ?? null},
                ${details ? JSON.stringify(details) : null}::jsonb)
        RETURNING id, created_at`) as { id: number; created_at: string }[];
      return text({ enregistre: true, execution: rows[0] });
    },
  );

  server.registerTool(
    "echo_liens_avis",
    {
      title: "Créer les liens « Utile / Hors sujet » d'un mail",
      description:
        "Pour un destinataire et les articles de SON mail, renvoie deux liens courts par article (utile, hors_sujet) à placer sous chaque article. À appeler une fois par destinataire, juste avant de composer son mail, en mode test comme en mode réel.",
      inputSchema: z.object({
        mode: z.enum(["test", "reel"]),
        destinataire_email: z.string(),
        articles: z.array(z.object({ titre: z.string(), url: z.string().optional(), theme: z.string().optional() })).max(60),
      }),
    },
    async ({ mode, destinataire_email, articles }) => text({ liens: await creerLiens(tenant.id, mode, destinataire_email, articles) }),
  );

  server.registerTool(
    "echo_modifier_theme",
    {
      title: "Compléter un thème dans le brouillon",
      description:
        "Ajoute ou retire des mots-clés, ajoute des précisions ou exclusions à UNE recherche d'un thème (ou des flux aux sources), peut changer sa priorité et la relier au dossier d'entreprise (`auto` : ses mots-clés suivent alors les concurrents, les fournisseurs ou les partenaires). La modification va dans le brouillon en cours (créé à partir de la version publiée s'il n'y en a pas) sans toucher au reste. `publier` = true publie aussitôt, seulement s'il n'y avait pas déjà un brouillon en cours (sinon l'utilisateur publie depuis la console). Ne l'appeler que sur demande explicite de l'utilisateur.",
      inputSchema: z.object({
        theme: z.string().describe("Nom ou identifiant de la recherche (ou du thème s'il n'a qu'une recherche)"),
        ajouter_mots_cles: z.array(z.string()).max(40).optional(),
        ajouter_precision: z.array(z.string()).max(40).optional(),
        ajouter_exclure: z.array(z.string()).max(40).optional(),
        ajouter_sources_rss: z.array(z.string().url()).max(20).optional(),
        priorite: z.enum(["haute", "normale"]).optional(),
        retirer_mots_cles: z.array(z.string()).max(60).optional().describe("Mots-clés à retirer (sans tenir compte des majuscules)"),
        auto: z.enum(["concurrents", "fournisseurs", "partenaires", "aucun"]).optional().describe("Relier la recherche au dossier d'entreprise ; « aucun » la délie"),
        publier: z.boolean().default(false),
      }),
    },
    async ({ theme, ajouter_mots_cles, ajouter_precision, ajouter_exclure, ajouter_sources_rss, priorite, retirer_mots_cles, auto, publier }) => {
      const { v, isDraft } = await working(tenant.id);
      if (!v) return text({ erreur: "Aucune configuration pour ce client." });
      const data = structuredClone(v.data) as Record<string, any>;
      convertir(data);
      const cible = theme.trim().toLowerCase();
      const toutes = (data.themes as any[]).flatMap((t) => (t.recherches as any[]).map((r) => ({ t, r })));
      const trouve = toutes.find(({ r }) => r.id === theme || String(r.nom).toLowerCase() === cible)
        ?? toutes.find(({ t }) => (t.id === theme || String(t.nom).toLowerCase() === cible) && t.recherches.length === 1);
      if (!trouve) return text({ erreur: `Recherche introuvable : ${theme}. Donner le nom ou l'identifiant d'une recherche.`, recherches: toutes.map(({ t, r }) => `${r.id} · ${t.nom} › ${r.nom}`) });
      const { t, r } = trouve;
      const fusion = (obj: any, cle: string, ajout?: string[]) => {
        const actuel: string[] = obj[cle] ?? [];
        const bas = new Set(actuel.map((x) => x.toLowerCase()));
        const neufs = (ajout ?? []).map((x) => x.trim()).filter((x) => x && !bas.has(x.toLowerCase()));
        obj[cle] = [...actuel, ...neufs];
        return neufs;
      };
      const ajoute = { mots_cles: fusion(r, "mots_cles", ajouter_mots_cles), precision: fusion(r, "precision", ajouter_precision), exclure: fusion(r, "exclure", ajouter_exclure), sources: [] as string[] };
      for (const u of ajouter_sources_rss ?? []) if (!(data.sources as any[]).some((x) => x.url === u)) { data.sources.push({ url: u, nom: "", actif: true, filtre: "pertinent", exclure: [] }); ajoute.sources.push(u); }
      const avant = r.priorite;
      if (priorite) r.priorite = priorite;
      const aRetirer = new Set((retirer_mots_cles ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean));
      const retires = ((r.mots_cles ?? []) as string[]).filter((m) => aRetirer.has(m.trim().toLowerCase()));
      if (retires.length) r.mots_cles = (r.mots_cles as string[]).filter((m) => !aRetirer.has(m.trim().toLowerCase()));
      const autoAvant = r.auto ?? "";
      if (auto) r.auto = auto === "aucun" ? "" : auto;
      if (publier && isDraft) return text({ erreur: "Un brouillon est déjà en cours dans la console : rien n'a été modifié. Le publier ou l'abandonner d'abord, ou relancer sans publier." });
      const version = await saveWorking(tenant.id, data, `Recherche « ${r.nom} » modifiée par Claude`);
      if (publier) await publishDraft(tenant.id);
      return text({ recherche: `${t.nom} › ${r.nom}`, version, statut: publier ? "publiée" : (isDraft ? "brouillon existant complété" : `nouveau brouillon créé depuis la v${v.version} publiée`), ajoute, retires, auto: { avant: autoAvant, apres: r.auto ?? "" }, priorite: { avant, apres: r.priorite }, ...(publier ? {} : { a_faire: "Publier depuis la console pour appliquer." }) });
    },
  );

  server.registerTool(
    "echo_modifier_reglages",
    {
      title: "Régler la collecte et les pages surveillées",
      description:
        "Change des réglages de collecte (nombre de recherches web, articles par thème, fraîcheur…) et ajoute des pages surveillées au dossier d'entreprise, en un seul appel. Va dans le brouillon en cours (créé depuis la version publiée s'il n'y en a pas) ; `publier` = true publie aussitôt, seulement s'il n'y avait pas déjà un brouillon en cours. Ne l'appeler que sur demande explicite de l'utilisateur.",
      inputSchema: z.object({
        collecte: z.object({
          recherches_web_max: z.number().int().min(0).max(60).optional(),
          recherche_web: z.boolean().optional(),
          articles_par_theme: z.number().int().min(1).max(30).optional(),
          suivi_dossiers_max: z.number().int().min(0).max(20).optional(),
          fraicheur_heures: z.number().int().min(6).max(168).optional(),
          fraicheur_lundi_heures: z.number().int().min(6).max(240).optional(),
        }).optional(),
        ajouter_pages: z.array(z.object({ nom: z.string().min(2).max(120), url: z.string().url(), type: z.string().max(40).default("") })).max(20).optional()
          .describe("Pages sans flux dont les nouveaux liens sont signalés chaque matin (actualités d'un concurrent, d'un fabricant, d'un organisme)"),
        publier: z.boolean().default(false),
      }),
    },
    async ({ collecte, ajouter_pages, publier }) => {
      const { v, isDraft } = await working(tenant.id);
      if (!v) return text({ erreur: "Aucune configuration pour ce client." });
      if (publier && isDraft) return text({ erreur: "Un brouillon est déjà en cours dans la console : rien n'a été modifié. Le publier ou l'abandonner d'abord, ou relancer sans publier." });
      const data = structuredClone(v.data) as Record<string, any>;
      const avant: Record<string, unknown> = {};
      if (collecte) {
        data.collecte = data.collecte ?? {};
        for (const [k, val] of Object.entries(collecte)) if (val !== undefined) { avant[k] = data.collecte[k]; data.collecte[k] = val; }
      }
      const ajoutees: string[] = [];
      const dejaLa: string[] = [];
      if (ajouter_pages?.length) {
        data.entreprise = data.entreprise ?? {};
        const pages: any[] = Array.isArray(data.entreprise.pages) ? data.entreprise.pages : [];
        const vues = new Set(pages.map((x) => String(x?.url ?? "").replace(/\/+$/, "").toLowerCase()));
        for (const p of ajouter_pages) {
          const cle = p.url.replace(/\/+$/, "").toLowerCase();
          if (vues.has(cle)) { dejaLa.push(p.url); continue; }
          vues.add(cle); pages.push({ nom: p.nom.trim(), url: p.url.trim(), type: p.type.trim() }); ajoutees.push(p.url);
        }
        data.entreprise.pages = pages;
      }
      const version = await saveWorking(tenant.id, data, "Réglages de collecte et pages surveillées modifiés par Claude");
      if (publier) await publishDraft(tenant.id);
      return text({ version, statut: publier ? "publiée" : (isDraft ? "brouillon existant complété" : `nouveau brouillon créé depuis la v${v.version} publiée`), collecte: { avant, apres: collecte ?? {} }, pages_ajoutees: ajoutees, pages_deja_presentes: dejaLa, pages_total: (data.entreprise?.pages ?? []).length });
    },
  );

  server.registerTool(
    "echo_modifier_consigne",
    {
      title: "Corriger le texte d'une consigne",
      description:
        "Remplace des passages exacts d'UNE consigne dans la configuration enregistrée (texte brut, avant remplacement des renvois comme {concurrents}) : chaque `ancien` doit y figurer une seule fois, sinon rien n'est modifié. Sert surtout à remplacer une liste recopiée à la main par son renvoi. Va dans le brouillon en cours (créé depuis la version publiée s'il n'y en a pas) ; `publier` = true publie aussitôt, seulement s'il n'y avait pas déjà un brouillon en cours. Ne l'appeler que sur demande explicite de l'utilisateur.",
      inputSchema: z.object({
        cle: z.string().max(40).describe("Clé de la consigne : contexte_entreprise, recherche_web, criteres_pertinence…"),
        remplacements: z.array(z.object({ ancien: z.string().min(1).max(4000), nouveau: z.string().max(4000) })).min(1).max(12),
        publier: z.boolean().default(false),
      }),
    },
    async ({ cle, remplacements, publier }) => {
      const { v, isDraft } = await working(tenant.id);
      if (!v) return text({ erreur: "Aucune configuration pour ce client." });
      const data = structuredClone(v.data) as Record<string, any>;
      const avant = data.consignes?.[cle];
      if (typeof avant !== "string") return text({ erreur: `Consigne introuvable : ${cle}.`, consignes: Object.keys(data.consignes ?? {}) });
      let texte = avant;
      for (const { ancien } of remplacements) {
        const n = texte.split(ancien).length - 1;
        if (n !== 1) return text({ erreur: `Passage trouvé ${n} fois au lieu d'une : rien n'a été modifié.`, passage: ancien.slice(0, 200), texte_actuel: avant });
      }
      for (const { ancien, nouveau } of remplacements) texte = texte.replace(ancien, () => nouveau);
      if (publier && isDraft) return text({ erreur: "Un brouillon est déjà en cours dans la console : rien n'a été modifié. Le publier ou l'abandonner d'abord, ou relancer sans publier." });
      data.consignes[cle] = texte;
      const version = await saveWorking(tenant.id, data, `Consigne « ${cle} » corrigée par Claude`);
      if (publier) await publishDraft(tenant.id);
      return text({ cle, version, statut: publier ? "publiée" : (isDraft ? "brouillon existant complété" : `nouveau brouillon créé depuis la v${v.version} publiée`), avant, apres: texte, tel_que_lu: resoudre(data).consignes?.[cle] });
    },
  );

  server.registerTool(
    "echo_proposer_consigne",
    {
      title: "Proposer d'améliorer une consigne",
      description: "Propose au client une phrase à ajouter à l'une de ses consignes, quand les retours des lecteurs montrent une erreur de tri qui se répète : au moins 2 « hors sujet » sur un même type d'article en 14 jours, ou un type d'article jugé « utile » que les consignes ne couvrent pas. Le client l'accepte ou l'ignore dans la console ; rien ne change sans lui. Une ou deux par semaine au plus, jamais pour un cas isolé. À appeler en fin d'édition, après le journal.",
      inputSchema: z.object({
        cle: z.string().max(40).describe("Consigne visée : criteres_pertinence (le plus souvent), contexte_entreprise, analyse_article, essentiel_du_jour, recherche_web, ou la clé d'une consigne personnalisée"),
        texte: z.string().min(8).max(400).describe("La phrase à ajouter, à l'impératif, précise et générale (« Écarter les études cliniques sans lien direct avec l'audition ou l'appareillage. »), jamais le titre d'un article"),
        raison: z.string().max(300).describe("Le constat qui la justifie, chiffré (« 4 « hors sujet » sur des études cliniques en 7 jours, par 2 lecteurs »)"),
      }),
    },
    async (inp) => text(await proposerSuggestion(tenant.id, inp)),
  );

  server.registerTool(
    "echo_lire_avis",
    {
      title: "Lire les retours des lecteurs",
      description:
        "Renvoie les retours « Utile / Hors sujet » sur N jours, organisés pour une notation PAR DESTINATAIRE : par_lecteur (les avis de chacun, qui ne jouent que sur son propre mail), collectif (avis de l'administrateur dans la console et convergences d'au moins 2 lecteurs, qui jouent pour tous), plus le bilan par thème. À lire au début de chaque édition ; la règle d'application est dans le champ regle.",
      inputSchema: z.object({ jours: z.number().int().min(1).max(90).default(30) }),
    },
    async ({ jours }) => text({
      ...(await preferences(tenant.id, jours)), par_theme: await statsParTheme(tenant.id, jours),
      lectures: {
        regle: "Ouvertures d'articles (clics, robots exclus), PAR LECTEUR. Pour chaque destinataire, appliquer l'`ajustement` (-1, 0, +1) du thème et de la source de l'article dans `par_lecteur[son e-mail]` : il ne joue que sur son mail à lui et se cumule avec ses avis Utile / Hors sujet, le tout borné à ±1. Un lecteur `exploitable: false` n'ouvre pas assez d'articles pour qu'on en déduise quoi que ce soit (il lit peut-être dans le mail) : ne rien ajuster pour lui.",
        par_lecteur: Object.fromEntries((await profilsLecture(tenant.id)).map((p) => [p.email, { recus: p.recus, ouverts: p.ouverts, taux: p.taux, exploitable: p.exploitable, themes: p.themes.filter((x) => x.ajustement), sources: p.sources.filter((x) => x.ajustement) }])),
      },
    }),
  );

  server.registerTool(
    "echo_lire_executions",
    {
      title: "Lire les comptes rendus d'exécution",
      description:
        "Renvoie les derniers comptes rendus d'exécution de ce client (statut, chiffres, résumé, erreur, détails des rejets). Sert au diagnostic et au suivi de la qualité.",
      inputSchema: z.object({ nombre: z.number().int().min(1).max(50).default(10) }),
    },
    async ({ nombre }) => {
      const rows = await sql()`SELECT id, created_at, mode, statut, articles_collectes, articles_retenus, mails_envoyes,
          duree_secondes, resume, erreur, details
        FROM executions WHERE tenant_id = ${tenant.id} ORDER BY created_at DESC LIMIT ${nombre}`;
      return text(rows);
    },
  );

  server.registerTool(
    "echo_importer_historique",
    {
      title: "Importer un historique d'envois",
      description:
        "Reprend des articles déjà envoyés par un ancien système, avec leur date d'envoi d'origine, pour éviter de les renvoyer. Les articles dont l'URL ou le titre est déjà dans l'historique sont ignorés. Ne l'appeler que sur demande explicite de l'utilisateur.",
      inputSchema: z.object({
        articles: z
          .array(article.extend({ date_envoi: z.string().describe("Date d'envoi d'origine, ISO 8601"), destinataires: z.array(z.string()).optional() }))
          .max(500),
      }),
    },
    async ({ articles }) => {
      const q = sql();
      let ajoutes = 0;
      for (const a of articles) {
        const rows = (await q`INSERT INTO historique (tenant_id, date_envoi, theme, titre, url, source, score, impact_type, impact_niveau, resume, destinataires)
          SELECT ${tenant.id}, ${a.date_envoi}::timestamptz, ${a.theme}, ${a.titre}, ${a.url ?? null}, ${a.source ?? null}, ${a.score ?? null},
                 ${a.impact_type ?? null}, ${a.impact_niveau ?? null}, ${a.resume ?? null}, ${a.destinataires ?? []}
          WHERE NOT EXISTS (SELECT 1 FROM historique h WHERE h.tenant_id = ${tenant.id}
                            AND (h.titre = ${a.titre} OR (${a.url ?? null}::text IS NOT NULL AND h.url = ${a.url ?? null})))
          RETURNING id`) as { id: number }[];
        ajoutes += rows.length;
      }
      return text({ recus: articles.length, ajoutes, ignores_doublons: articles.length - ajoutes });
    },
  );

  server.registerTool(
    "echo_importer_configuration",
    {
      title: "Importer une configuration",
      description:
        "Enregistre une nouvelle version complète de la configuration de ce client (par exemple reprise de l'ancienne base PostgreSQL). Par défaut elle reste en brouillon ; avec publier=true elle devient la version utilisée par les éditions. Ne l'appeler que sur demande explicite de l'utilisateur.",
      inputSchema: z.object({
        configuration: z
          .object({
            schema_version: z.number().int(),
            entreprise: z.object({ nom: z.string() }).passthrough(),
            themes: z.array(z.object({ nom: z.string() }).passthrough()),
            destinataires: z.array(z.object({ email: z.string() }).passthrough()),
          })
          .passthrough(),
        publier: z.boolean().default(false),
        note: z.string().optional(),
      }),
    },
    async ({ configuration, publier, note }) => {
      const q = sql();
      const last = (await q`SELECT COALESCE(MAX(version), 0) AS v FROM configs WHERE tenant_id = ${tenant.id}`) as { v: number }[];
      const version = Number(last[0].v) + 1;
      if (publier) await q`UPDATE configs SET statut = 'archive' WHERE tenant_id = ${tenant.id} AND statut = 'publie'`;
      await q`INSERT INTO configs (tenant_id, version, statut, data, note)
        VALUES (${tenant.id}, ${version}, ${publier ? "publie" : "brouillon"}, ${JSON.stringify(configuration)}::jsonb, ${note ?? null})`;
      return text({ version, statut: publier ? "publie" : "brouillon", themes: configuration.themes.length, destinataires: configuration.destinataires.length });
    },
  );

  server.registerTool(
    "echo_lire_flux",
    {
      title: "Lire les flux RSS des thèmes",
      description:
        "Lit côté serveur Echo tous les flux RSS/Atom des sources actives de la configuration publiée et renvoie, par source, les articles (titre, url, date ISO, extrait) publiés dans la fenêtre demandée. À utiliser à la place de WebFetch pour les flux : plus rapide, daté, sans autorisation à demander. Respecte robots.txt.",
      inputSchema: z.object({
        heures: z.number().int().min(1).max(720).default(30).describe("Fenêtre de fraîcheur en heures (collecte.fraicheur_heures, ou fraicheur_lundi_heures le lundi)"),
        themes: z.array(z.string()).optional().describe("Ignoré : toutes les sources actives sont lues"),
      }),
    },
    async ({ heures }) => {
      const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, unknown> }[];
      if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
      const { lire: sources, en_pause } = await fluxALire(tenant.id, rows[0].data);
      const depuis = new Date(Date.now() - heures * 36e5);
      // Sources « jamais vu » : fenêtre longue, mais seuls les contenus encore inconnus de la mémoire passent au-delà de la fenêtre habituelle.
      const longues = sources.filter((x) => x.fenetre_jours > 0);
      const dejaLues = new Set(((await sql()`SELECT url FROM etat_flux WHERE tenant_id = ${tenant.id} AND dernier_ok IS NOT NULL`.catch(() => [])) as { url: string }[]).map((x) => x.url));
      const lus = [
        ...(await lireFlux(sources.filter((x) => !x.fenetre_jours).map((x) => x.url), depuis)),
        ...(await Promise.all(longues.map(async (x) => (await lireFlux([x.url], new Date(Date.now() - x.fenetre_jours * 864e5)))[0]))),
      ];
      const anciens = lus.filter((r) => longues.some((x) => x.url === r.url)).flatMap((r) => r.articles.filter((a) => a.date && new Date(a.date) < depuis));
      const connus = anciens.length ? new Set(((await sql()`SELECT cle FROM collecte WHERE tenant_id = ${tenant.id} AND cle = ANY(${anciens.map((a) => cleDe(a))}::text[])`) as { cle: string }[]).map((x) => x.cle)) : new Set<string>();
      const toutLu = lus.flatMap((r) => { const s = sources.find((x) => x.url === r.url); return r.articles.map((a) => ({ titre: a.titre, url: a.url, date: a.date, extrait: a.extrait, source: s?.nom || undefined })); });
      for (const r of lus) {
        if (!longues.some((x) => x.url === r.url)) continue;
        // Première lecture d'une source : pas de rattrapage, on mémorise seulement.
        r.articles = r.articles.filter((a) => !a.date || new Date(a.date) >= depuis || (dejaLues.has(r.url) && !connus.has(cleDe(a)))).map((a) => (a.date && new Date(a.date) < depuis ? { ...a, jamais_vu: true } : a));
      }
      await noterLecture(tenant.id, lus).catch((e) => console.error("noterLecture", e));
      // Mémoire de collecte : tout ce qui est lu est retenu, même ce qui ne sera pas envoyé (avant le tri du serveur).
      await memoriser(tenant.id, "flux", toutLu);
      // Tri côté serveur : ce qui ne demande aucun jugement ne passe pas par Claude.
      const cfg = rows[0].data as Record<string, any>;
      const ecartes: Ecarte[] = [];
      if (cfg?.collecte?.prefiltre_serveur !== false) {
        const cible = await cibleEnCours(tenant.id);
        // Planning par destinataire : dès qu'un lecteur a son propre rythme, seuls les lecteurs du jour sont visés et un article
        // archivé un jour précédent n'est pas relu (il arrive aux autres par le rattrapage).
        const plan = cible ? null : await planDuJour(tenant.id, cfg, aujourdhuiParis()).catch(() => null);
        const perso = !!plan?.auMoinsUnPerso;
        const lecteurs = cible ?? (perso && plan ? plan.servis.map((d) => String(d.email).trim().toLowerCase()) : ((cfg.destinataires ?? []) as Record<string, any>[]).filter((d) => d.actif !== false && d.email).map((d) => String(d.email).trim().toLowerCase()));
        const jours = Number(cfg?.analyse?.anti_repetition_jours) || 7;
        const dossiers = ((await sql()`SELECT nom FROM dossiers WHERE tenant_id = ${tenant.id} AND statut = 'ouvert'`.catch(() => [])) as { nom: string }[]).map((d) => d.nom);
        const [voc, envoyes] = [vocabulaireClient(cfg, dossiers), await dejaEnvoyes(tenant.id, lecteurs, jours, perso).catch(() => new Set<string>())];
        for (const r of lus) {
          const s = sources.find((x) => x.url === r.url);
          if (!s || r.statut !== "ok") continue;
          const t = prefiltrer(r.articles, { nom: s.nom, filtre: s.apprise ? "pertinent" : s.filtre, exclure: s.exclure }, voc, envoyes);
          r.articles = t.garde;
          ecartes.push(...t.ecartes);
        }
      }
      for (const r of lus) r.articles = r.articles.map((a) => ({ ...a, extrait: a.extrait.slice(0, 280) }));
      const res = new Map(lus.map((r) => [r.url, r]));
      const qual = await qualites(tenant.id).catch(() => new Map());
      const parRaison = ecartes.reduce<Record<string, number>>((m, e) => ({ ...m, [e.raison]: (m[e.raison] ?? 0) + 1 }), {});
      return text({
        fenetre_heures: heures,
        depuis: depuis.toISOString(),
        sources: sources.map((x) => { const r = res.get(x.url); return { nom: x.nom, filtre: x.filtre, ...(x.exclure.length ? { exclure: x.exclure } : {}), ...("theme" in x && x.theme ? { theme_suggere: x.theme } : {}), ...(x.apprise ? { apprise: true } : {}), qualite_30j: qual.get(domaine(x.url)) ?? null, statut: r?.statut, ...(r?.erreur ? { erreur: r.erreur } : {}), articles: r?.articles ?? [] }; }),
        en_pause: en_pause.map((x) => ({ nom: x.nom, url: x.url, raison: "illisible plusieurs fois de suite : relu automatiquement dans 7 jours" })),
        illisibles: [...res.values()].filter((r) => r.statut !== "ok").map((r) => ({ url: r.url, statut: r.statut, erreur: r.erreur })),
        ...(ecartes.length ? { tri_serveur: {
          principe: "Déjà écartés par le serveur (et mémorisés pour les tendances) : mot exclu de la source, déjà envoyé à tous les lecteurs visés, ou source « pertinent » sans aucun mot-clé des recherches ni entité du dossier d'entreprise. Si l'un de ces titres est manifestement important pour l'entreprise malgré tout, le reprendre (echo_lire_pages pour le dater et le résumer) ; sinon ne rien en faire. Les compter dans le journal (rejets : mot_exclu, doublon_historique, hors_theme).",
          par_raison: parRaison,
          titres: ecartes.slice(0, 60).map((e) => `${e.titre} (${e.source}, ${e.raison})`),
        } } : {}),
        note: "Classer chaque article dans le thème (section du mail) qui lui correspond le mieux. Filtre « tout » : tous les articles sont candidats. Filtre « pertinent » : ne garder que les articles en rapport avec une recherche d'un thème. Dédoublonner par URL. Un article sans date (date null) est à vérifier avec echo_lire_pages. Un article `jamais_vu: true` est plus ancien que la fenêtre mais Echo ne l'avait encore jamais rencontré : il compte comme nouveau (ne pas l'écarter pour « trop ancien »).",
      });
    },
  );

  server.registerTool(
    "echo_lire_pages",
    {
      title: "Lire des pages d'articles",
      description:
        "Ouvre côté serveur Echo jusqu'à 15 pages web (par exemple des résultats de recherche web) et renvoie pour chacune : titre, date de publication détectée, source, description et début du texte. Sert à dater et résumer un article sans WebFetch. Respecte robots.txt.",
      inputSchema: z.object({ urls: z.array(z.string().url()).min(1).max(15) }),
    },
    async ({ urls }) => {
      const pages = await lirePages([...new Set(urls)]);
      await memoriser(tenant.id, "page", pages.filter((p) => p.statut === "ok" && p.titre).map((p) => ({ titre: p.titre!, url: p.url, date: p.date, source: p.source, extrait: p.description })));
      return text(pages);
    },
  );

  server.registerTool(
    "echo_memoriser_collecte",
    {
      title: "Mémoriser les résultats de recherche",
      description:
        "Enregistre dans la mémoire de collecte les articles trouvés par recherche web, y compris ceux qui ne seront PAS envoyés (note trop basse, hors fenêtre de quelques jours, doublon de sujet). Les flux et les pages lus par le serveur sont déjà mémorisés. Cette mémoire sert à repérer les tendances émergentes : un concurrent, un fournisseur, un partenaire ou un sujet cité de plus en plus souvent. À appeler une fois par édition, après la collecte.",
      inputSchema: z.object({
        articles: z.array(z.object({
          titre: z.string(),
          url: z.string().optional(),
          source: z.string().optional(),
          date: z.string().optional().describe("Date de publication ISO si connue"),
          extrait: z.string().optional().describe("Une ou deux phrases : les noms propres et les lieux cités comptent"),
          sujets: z.array(z.string()).max(2).optional().describe("Étiquette courte et stable du fait de fond, ex. « Reste à charge zéro », « Déserts médicaux »"),
          recherche: z.string().optional().describe("Nom de la recherche (themes[].recherches[].nom) qui a ramené ce résultat"),
        })).max(200),
        organismes_verifies: z.array(z.string()).max(30).optional().describe("Noms des organismes de `couverture.a_verifier` pour lesquels une recherche ciblée vient d'être faite, qu'elle ait trouvé quelque chose ou non"),
      }),
    },
    async ({ articles, organismes_verifies }) => {
      const cles = articles.map((a) => cleDe(a));
      const connus = cles.length ? new Set(((await sql()`SELECT cle FROM collecte WHERE tenant_id = ${tenant.id} AND cle = ANY(${cles}::text[])`) as { cle: string }[]).map((x) => x.cle)) : new Set<string>();
      const nouveaux = await memoriser(tenant.id, "recherche", articles);
      if (organismes_verifies?.length) await marquerVerifies(tenant.id, organismes_verifies);
      return text({ recus: articles.length, nouveaux, deja_connus: articles.filter((a, i) => connus.has(cles[i])).map((a) => a.url ?? a.titre),
        regle: "Pour un thème en « jamais vu » (themes[].fenetre_jours) et pour le suivi des dossiers : un résultat absent de `deja_connus` et publié depuis moins de N jours compte comme nouveau, même hors fenêtre de fraîcheur. Un résultat présent dans `deja_connus` a déjà été rencontré : l'écarter s'il est hors fenêtre." });
    },
  );

  server.registerTool(
    "echo_tester_sites",
    {
      title: "Tester les flux de sites",
      description: "Cherche, pour une liste de sites, un flux RSS/Atom lisible avec des articles récents (page d'accueil puis adresses usuelles), en respectant robots.txt. Sert à choisir les sources à ajouter. Ne modifie rien.",
      inputSchema: z.object({ sites: z.array(z.string()).min(1).max(12).describe("Noms de domaine ou adresses, ex. exemple.fr") }),
    },
    async ({ sites }) => {
      const dom = (x: string) => x.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
      const res = await Promise.all([...new Set(sites.map(dom))].filter(Boolean).map(async (d) => {
        const r = await Promise.race([decouvrirFlux(d), new Promise<{ url: null; raison: string }>((ok) => setTimeout(() => ok({ url: null, raison: "délai dépassé" }), 25000))]).catch((e) => ({ url: null, raison: String((e as Error).message).slice(0, 100) }));
        return { site: d, flux: r.url, resultat: r.raison };
      }));
      return text({ sites: res });
    },
  );

  server.registerTool(
    "echo_completer_veille",
    {
      title: "Ajouter des sources et des organismes au brouillon",
      description: "Ajoute des sources (flux RSS) et des organismes à surveiller au brouillon en cours (créé à partir de la version publiée s'il n'existe pas), sans rien retirer ni remplacer : les entrées déjà présentes sont ignorées. Peut aussi régler la fenêtre « jamais vu » d'un thème. À publier ensuite dans la console.",
      inputSchema: z.object({
        sources: z.array(z.object({ url: z.string().url(), nom: z.string(), filtre: z.enum(["tout", "pertinent"]).default("pertinent"), jamais_vu: z.boolean().default(false) })).max(60).optional(),
        organismes: z.array(z.object({ nom: z.string(), site: z.string().default(""), categorie: z.string().default(""), importance: z.enum(["Haute", "Normale"]).default("Normale") })).max(150).optional(),
        themes_jamais_vu: z.array(z.object({ theme: z.string(), jours: z.number().int().min(0).max(30) })).max(20).optional(),
      }),
    },
    async (inp) => text(await completerVeille(tenant.id, inp)),
  );

  /** Mise en page d'un mail (outil echo_composer_mail et reprise de l'édition pour un envoi immédiat). */
  const composer = async (inp: EntreeMail) => {
    const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
    if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
    const cfg = rows[0].data;
    const email = inp.destinataire_email.trim().toLowerCase();
    const refus = refusPreparation(email);
    if (refus) return text({ erreur: refus });
    if (inp.mode === "reel") {
      const cible = await cibleEnCours(tenant.id);
      if (cible) {
        if (!cible.includes(email)) return text({ erreur: `Envoi immédiat en cours limité à : ${cible.join(", ")}. Ne pas envoyer à ${email}.` });
      } else {
        const ok = (cfg.destinataires ?? []).some((d: any) => d.actif !== false && String(d.email || "").trim().toLowerCase() === email);
        if (!ok) return text({ erreur: `En mode réel, ${email} doit être un destinataire actif de la configuration publiée.` });
      }
    }
    // Garde-fou : un article ramené par deux recherches ne paraît qu'une fois (même adresse ou même titre).
    const duJour = sansDoublons(inp.articles).articles;
    // Rattrapage d'un lecteur non quotidien : les articles sont repris de l'archive par identifiant (textes écrits le jour de l'analyse).
    const destPlan = (cfg.destinataires ?? []).find((d: any) => String(d.email || "").trim().toLowerCase() === email);
    const repris = inp.rattrapage?.length ? await articlesArchives(tenant.id, inp.rattrapage.map((r) => r.id)) : [];
    const rattrapes = repris.map((r) => {
      const dem = inp.rattrapage!.find((x) => x.id === r.id);
      return { theme: String(r.theme ?? ""), titre: String(r.titre), url: r.url ?? undefined, source: r.source ?? undefined, date: dateLisible(String(r.jour)).replace(/^\S+ /, ""),
        score: dem?.score ?? r.score ?? undefined, impact_type: r.impact_type ?? undefined, impact_niveau: r.impact_niveau ?? undefined, resume: r.resume ?? undefined,
        pour_entreprise: r.pour_entreprise ?? undefined, action: dem?.action || undefined, confirmations: r.confirmations ?? undefined, proximite: r.proximite ?? undefined, dossier: r.dossier ?? undefined } as EntreeMail["articles"][number];
    });
    const periode = rattrapes.length && destPlan ? periodeLecteur(cfg, destPlan, aujourdhuiParis()) : null;
    const dd = sansDoublons([...inp.articles, ...rattrapes]);
    inp = { ...inp, articles: dd.articles };
    const prio: Record<string, number> = { haute: 0, normale: 1, basse: 2 };
    const ordreThemes = [...(cfg.themes ?? [])]
      .map((t: any, i: number) => ({ nom: String(t.nom), r: (prio[String(t.priorite)] ?? 1) * 1000 + i }))
      .sort((a, b) => a.r - b.r).map((t) => t.nom);
    const liens = inp.articles.length ? await creerLiens(tenant.id, inp.mode, email, inp.articles.map((a) => ({ titre: a.titre, url: a.url, theme: a.theme, source: a.source, score: a.score }))) : [];
    if (inp.tendances_analyses?.length) await noterAnalyses(tenant.id, inp.tendances_analyses);
    const tendances = (await aSignaler(tenant.id, cfg)).map((t) => ({ nom: t.nom, type: LIBELLE[t.type], constat: phrase(t), analyse: t.analyse ?? null,
      villes: t.villes.length ? `${t.villes.map((v) => v.ville).join(", ")} (${t.villes.reduce((n, v) => n + v.sites, 0)} de vos sites)` : null,
      articles: t.articles.slice(0, 3).map((a) => ({ titre: a.titre, url: a.url ?? undefined, source: a.source ?? undefined })) }));
    // Les liens des tendances passent aussi par Echo, pour que leurs ouvertures comptent.
    for (const t of tendances) {
      const l = await creerLiens(tenant.id, inp.mode, email, t.articles.map((a) => ({ titre: a.titre, url: a.url, theme: "Tendances émergentes", source: a.source })), "tendance");
      t.articles = t.articles.map((a, i) => ({ ...a, url: l[i]?.lire ?? a.url }));
    }
    // Dossiers suivis : un lecteur ne voit que ceux de ses thèmes, et chacun une seule fois même s'il relève de plusieurs thèmes.
    const dest = (cfg.destinataires ?? []).find((d: any) => String(d.email || "").trim().toLowerCase() === email);
    let pourLui = (_nom: string) => true;
    if (dest && Array.isArray(dest.themes)) {
      const siens = new Set(vue(cfg).themes.filter((t) => dest.themes.includes(t.id)).map((t) => t.nom));
      const [td, ids] = await Promise.all([themesDossiers(tenant.id, cfg), sql()`SELECT id, lower(nom) AS nom FROM dossiers WHERE tenant_id = ${tenant.id}`]) as [Awaited<ReturnType<typeof themesDossiers>>, { id: number; nom: string }[]];
      pourLui = (nom) => { const id = ids.find((x) => x.nom === nom.trim().toLowerCase())?.id; const noms = id ? td.get(Number(id))?.noms ?? [] : []; return !noms.length || noms.some((n) => siens.has(n)); };
    }
    const dossiersLecteur = (inp.dossiers ?? []).filter((d, i, l) => l.findIndex((x) => x.nom.trim().toLowerCase() === d.nom.trim().toLowerCase()) === i).filter((d) => pourLui(d.nom));
    // « Ça avance » : une ligne par fait nouveau d'un dossier, doublons retirés ; le lien passe par Echo pour compter les lectures.
    const suivisBruts = (inp.suivis ?? []).filter((x, i, l) => l.findIndex((y) => y.dossier.trim().toLowerCase() === x.dossier.trim().toLowerCase() && y.fait.trim() === x.fait.trim()) === i).filter((x) => pourLui(x.dossier));
    const liensSuivis = suivisBruts.length ? await creerLiens(tenant.id, inp.mode, email, suivisBruts.map((x) => ({ titre: `${x.dossier} : ${x.fait}`, url: x.url, theme: "Dossiers suivis", source: x.source })), "suivi") : [];
    const suivisLecteur = suivisBruts.map((x, i) => ({ ...x, lien: liensSuivis[i]?.lire ?? x.url }));
    // « Échéances » : échéances des dossiers suivis du lecteur à 7 jours, et issues encore attendues (sauf si le mail du jour en parle déjà).
    const traites = new Set([...inp.articles.map((a) => a.dossier), ...suivisBruts.map((x) => x.dossier)].filter(Boolean).map((x) => String(x).trim().toLowerCase()));
    const agendaLecteur = (await agendaDossiers(tenant.id, 7).catch(() => []))
      .filter((x) => pourLui(x.dossier) && !(x.attente && traites.has(x.dossier.trim().toLowerCase())))
      .slice(0, 6)
      .map((x) => ({ quand: x.attente ? `Prévu ${quand(x.date).toLowerCase()}` : quand(x.date), libelle: x.libelle, dossier: x.dossier, attente: x.attente, prioritaire: x.priorite === "haute" }));
    const now = new Date();
    const dateLongue = now.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const dateObjet = now.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" });
    const r = rendreMail({
      entreprise: String(cfg.entreprise?.nom || tenant.nom),
      identite: cfg.identite ?? {},
      ordreThemes,
      mode: inp.mode,
      prenom: inp.prenom,
      role: dest?.role ? String(dest.role) : null,
      dateLongue,
      dateObjet,
      periode,
      essentiel: inp.essentiel,
      recap: inp.recap ?? null,
      decisions: inp.decisions ?? [],
      dossiers: dossiersLecteur,
      suivis: suivisLecteur,
      agenda: agendaLecteur,
      tendances,
      articles: inp.articles.map((a, i) => ({ ...a, lien_utile: liens[i]?.utile, lien_hors_sujet: liens[i]?.hors_sujet, lien_lire: liens[i]?.lire })),
      rien_de_nouveau: inp.rien_de_nouveau ?? null,
      chiffres_test: inp.mode === "test" ? inp.chiffres_test ?? null : null,
      contact: cfg.alertes?.email ?? null,
    });
    if (inp.mode === "reel") await enregistrerComposition(tenant.id, email, { essentiel: inp.essentiel, articles: duJour, decisions: inp.decisions, dossiers: inp.dossiers, suivis: inp.suivis, recap: inp.recap }).catch((e) => console.error("composition", e));
    return text({ a: email, objet: r.objet, html: r.html, texte: r.texte,
      ...(inp.rattrapage?.length ? { rattrapage_repris: repris.map((x) => x.id), ...(repris.length < inp.rattrapage.length ? { rattrapage_introuvables: inp.rattrapage.map((x) => x.id).filter((i) => !repris.some((x) => x.id === i)) } : {}) } : {}),
      ...(dd.retires.length ? { doublons_retires: dd.retires } : {}),
      consigne: "Envoyer avec Gmail send_message : to = a, subject = objet, htmlBody = html, body = texte, sans rien modifier." + (dd.retires.length ? " Des doublons ont été retirés du mail (doublons_retires) : ne pas les archiver, les compter en doublon_edition dans le journal." : "") });
};

  server.registerTool(
    "echo_composer_mail",
    {
      title: "Composer le mail d'un destinataire",
      description:
        "Met en page le bulletin d'un destinataire avec le gabarit Echo (charte du client, en-tête, vue d'ensemble, essentiel du jour, décisions attendues, échéances, cartes d'articles avec codes d'impact, boutons Utile / Hors sujet, semaine en bref, pied). Crée aussi les liens de retour. Renvoie objet, html et texte : les passer TELS QUELS à Gmail send_message (subject, htmlBody, body). Un appel par destinataire.",
      inputSchema: entreeMail,
    },
    async (inp) => composer(inp),
  );

  server.registerTool(
    "echo_envoyer_mail",
    {
      title: "Composer et envoyer le mail d'un destinataire (envoi par le serveur)",
      description:
        "Même entrée que echo_composer_mail, mais le serveur Echo met en page ET envoie le mail par SMTP (réglages de la page « Envoi des mails » de la console). Renvoie un compte rendu court, sans le HTML : rien à envoyer avec Gmail. Si l'envoi par le serveur n'est pas actif ou échoue, renvoie objet / html / texte avec envoye = false : envoyer alors ce mail avec Gmail send_message, tel quel. Un appel par destinataire. Archiver ensuite comme d'habitude avec echo_archiver_envoi.",
      inputSchema: entreeMail,
    },
    async (inp) => {
      const out = await composer(inp);
      const mail = JSON.parse(out.content[0].text) as Record<string, any>;
      if (mail.erreur) return out;
      const etat = await lireEnvoi(tenant.id);
      const { html, texte, objet, a, consigne: _c, ...reste } = mail;
      if (!etat.actif) return text({ ...mail, envoye: false, repli: "gmail", raison: etat.reglages.mode === "serveur" ? `Réglages d'envoi incomplets : ${etat.problemes.join(" ")}` : "Envoi par le serveur désactivé pour ce client.", consigne: "Envoyer avec Gmail send_message : to = a, subject = objet, htmlBody = html, body = texte, sans rien modifier." });
      const r = await envoyerMail(tenant.id, tenant.nom, { a, objet, html, texte, mode: inp.mode }, etat);
      if (!r.envoye) return text({ ...mail, envoye: false, repli: "gmail", raison: r.erreur, consigne: "L'envoi par le serveur a échoué : envoyer ce mail avec Gmail send_message (to = a, subject = objet, htmlBody = html, body = texte), sans rien modifier, et signaler l'échec dans le journal." });
      return text({ a, objet, envoye: true, par: "serveur", message_id: r.message_id, ...reste });
    },
  );

  server.registerTool(
    "echo_lire_dossiers",
    {
      title: "Lire les dossiers suivis",
      description: "Renvoie les dossiers suivis ouverts (sujets qui vivent dans le temps : un projet de loi, un concurrent, une réforme) avec leur état, leurs dernières étapes et leurs échéances. À lire au début de chaque édition pour rattacher les signaux du jour et détecter ce qui a bougé.",
      inputSchema: z.object({ inclure_clos: z.boolean().default(false), etapes_par_dossier: z.number().int().min(0).max(20).default(5) }),
    },
    async ({ inclure_clos, etapes_par_dossier }) => {
      const tous = await listeDossiers(tenant.id, inclure_clos ? ["ouvert", "propose", "clos", "refuse"] : ["ouvert", "propose", "refuse"]);
      const fiche = async (d: (typeof tous)[number]) => ({ id: d.id, nom: d.nom, statut: d.statut, priorite: d.priorite, description: d.description, etat: d.etat,
        enjeu: d.enjeu, scenarios: d.scenarios, notre_position: d.position, echeances: d.echeances, maj: d.updated_at,
        etapes: etapes_par_dossier ? await etapesDossier(d.id, etapes_par_dossier) : [] });
      const suivis = [], proposes = [], clos = [];
      for (const d of tous) {
        if (d.statut === "ouvert") suivis.push(await fiche(d));
        else if (d.statut === "propose") proposes.push(await fiche(d));
        else if (d.statut === "clos") clos.push(await fiche(d));
      }
      const refuses = tous.filter((d) => d.statut === "refuse").map((d) => d.nom);
      const issues = (await agendaDossiers(tenant.id, 0)).filter((x) => x.attente).map((x) => ({ dossier: x.dossier, echeance: x.date, libelle: x.libelle }));
      return text({
        dossiers: suivis,
        proposes,
        ...(clos.length ? { clos } : {}),
        refuses,
        prochaines_echeances: await prochainesEcheances(tenant.id, 30),
        issues_attendues: issues,
        a_completer: suivis.concat(proposes).filter((d) => !d.enjeu || !(d.scenarios ?? []).length).map((d) => d.nom),
        suivi: "Suivi actif : d'abord les `issues_attendues` (échéance passée dont le résultat n'est pas encore connu : chercher le résultat du vote, de la décision ou de la publication), puis chaque dossier suivi par priorité (haute, normale ; basse seulement s'il reste du budget), les plus anciennement mis à jour d'abord, dans la limite de `collecte.suivi_dossiers_max` (5 si absent) : UNE recherche web ciblée sur sa prochaine étape attendue. Ces recherches s'ajoutent au budget des thèmes. Un résultat jamais rencontré et publié depuis moins de 14 jours compte comme nouveau. Fait nouveau : article (tournant) ou ligne « Ça avance » (suite), puis echo_maj_dossier (étape datée, état, échéances avec toute date annoncée). Sinon ne rien écrire.",
        regles: [
          "`notre_position` est la position ou la décision de l'entreprise sur le dossier, écrite par le client : en tenir compte dans l'essentiel, l'action des articles et « Décisions attendues » (ne pas recommander l'inverse sans fait nouveau, le signaler alors explicitement) ; ne pas la recopier telle quelle dans le mail.",
          "`a_completer` : dossiers sans enjeu ni scénarios. À la fin de l'édition, les rédiger avec echo_maj_dossier (`enjeu` : ce qui se joue pour l'entreprise en une ou deux phrases, chiffré si le dossier d'entreprise le permet ; `scenarios` : 2 ou 3 issues possibles, chacune avec sa conséquence concrète pour l'entreprise). Les mettre à jour quand un tournant change la donne.",
          "`proposes` : dossiers ouverts par Echo et pas encore acceptés par le client. Les mettre à jour normalement (étapes, état, échéances) ; leurs suites peuvent figurer dans « Ça avance ». Ils n'entrent dans l'agenda du mail qu'une fois acceptés.",
          "`refuses` : sujets que le client ne veut pas suivre. Ne jamais rouvrir un dossier sur ces sujets ; leurs articles restent possibles s'ils sont importants, sans dossier.",
          "Les échéances du mail (à 7 jours, et issues attendues) sont ajoutées par le serveur à partir des dossiers : ne pas les répéter dans l'essentiel. Une date nouvelle apprise aujourd'hui (vote, publication, événement) s'enregistre comme échéance du dossier avec echo_maj_dossier, pour qu'elle y figure.",
        ],
      });
    },
  );

  server.registerTool(
    "echo_maj_dossier",
    {
      title: "Créer ou mettre à jour un dossier suivi",
      description: "Crée le dossier s'il n'existe pas (par son nom), ajoute une étape datée (ce qui a bougé, avec l'article source), met à jour l'état en une phrase, l'enjeu et les scénarios pour l'entreprise, et la liste des échéances à venir (les échéances passées et celles saisies par le client sont conservées par le serveur). À appeler après l'envoi pour chaque dossier touché par un signal du jour, et pour les dossiers `a_completer`. Ouvrir un nouveau dossier seulement pour un sujet qui va durer (plusieurs semaines) et compter pour l'entreprise : il arrive « proposé » et le client l'accepte ou le refuse dans la console.",
      inputSchema: z.object({
        nom: z.string().min(2).max(120),
        description: z.string().max(600).optional().describe("Pourquoi ce dossier compte pour l'entreprise (à la création)"),
        etat: z.string().max(400).optional().describe("Où en est le sujet aujourd'hui, en une phrase"),
        etape: z.object({ date: z.string().optional().describe("AAAA-MM-JJ, défaut aujourd'hui"), texte: z.string().max(600), url: z.string().optional() }).optional(),
        echeances: z.array(z.object({ date: z.string().describe("AAAA-MM-JJ"), libelle: z.string().max(200) })).max(12).optional().describe("Remplace la liste complète des échéances à venir"),
        statut: z.enum(["ouvert", "clos"]).optional(),
        themes: z.array(z.string()).max(5).optional().describe("À la création : noms des thèmes (sections du mail) dont relève le dossier. Un dossier peut relever de plusieurs thèmes."),
        enjeu: z.string().max(500).optional().describe("Ce qui se joue pour l'entreprise, en une ou deux phrases, chiffré si possible (« la taxe de 3,6 % renchérirait vos achats d'aides auditives »). À la création, puis quand un tournant change la donne."),
        scenarios: z.array(z.object({ cas: z.string().max(160).describe("L'issue possible : « Adoptée », « Rejetée », « Reportée à 2027 »"), consequence: z.string().max(300).describe("Ce que cette issue change concrètement pour l'entreprise") })).max(4).optional().describe("2 ou 3 issues possibles et leur conséquence pour l'entreprise. Remplace la liste."),
      }),
    },
    async (inp) => {
      const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
      const a = rows.length ? alias(rows[0].data) : (x: string) => x;
      const th = rows.length ? vue(rows[0].data).themes : [];
      const themes_ids = [...new Set((inp.themes ?? []).map((n) => th.find((t) => t.nom === a(n))?.id).filter(Boolean))] as string[];
      const r = await majDossier(tenant.id, { ...inp, themes_ids, origine: "echo" });
      if (r.refuse) return text({ ok: false, id: r.id, statut: "refuse", message: "Le client a refusé de suivre ce sujet : ne pas le rouvrir ni le reproposer. Ses articles importants restent possibles, sans dossier." });
      return text({ ok: true, id: r.id, statut: r.statut, ...(r.cree && r.statut === "propose" ? { message: "Nouveau dossier proposé au client : il le validera dans la console. D'ici là il est mis à jour normalement mais n'entre pas dans l'agenda du mail." } : {}) });
    },
  );

  server.registerTool(
    "echo_lire_actions",
    {
      title: "Lire les recommandations récentes",
      description: `Renvoie les actions déjà recommandées dans les bulletins des ${RAPPEL} derniers jours, pour ne pas les répéter. Il n'y a pas de suivi manuel : passé ce délai, une recommandation est considérée comme close.`,
      inputSchema: z.object({ statut: z.enum(["ouverte", "faite", "ecartee"]).optional().describe("Ignoré"), limite: z.number().int().min(1).max(200).default(60).describe("Ignoré") }),
    },
    async () => {
      const recentes = await recommandationsRecentes(tenant.id);
      return text({ actions: recentes, regle: `Ne pas reproposer une de ces recommandations, sauf si un FAIT NOUVEAU la relance : dans ce cas la reformuler et ajouter dans son enjeu « déjà signalé le <date> ». Personne ne tient de registre : ne jamais parler d'actions « faites », « ouvertes » ou « en retard ».` });
    },
  );

  server.registerTool(
    "echo_proposer_actions",
    {
      title: "Mémoriser les actions recommandées",
      description: "Enregistre dans le registre les décisions ou actions que l'édition du jour recommande : titre à l'impératif, responsable (rôle : Direction, Réseau, Marketing, Finance, RH, Achats…), échéance si elle existe, enjeu chiffré ou qualifié, article source, dossier. Une action = une décision concrète, pas « surveiller ». 0 à 3 par édition. Les doublons d'actions encore ouvertes sont ignorés.",
      inputSchema: z.object({
        actions: z.array(z.object({
          titre: z.string().max(200), detail: z.string().max(1000).optional(), responsable: z.string().max(80).optional(),
          echeance: z.string().optional().describe("AAAA-MM-JJ"), enjeu: z.string().max(300).optional(),
          source_titre: z.string().max(300).optional(), source_url: z.string().optional(), dossier: z.string().max(120).optional(),
        })).min(1).max(10),
      }),
    },
    async ({ actions }) => text(await ajouterActions(tenant.id, actions)),
  );
  server.registerTool(
    "echo_verifier_organismes",
    {
      title: "Contrôler les organismes sans flux (empreinte de page)",
      description: "Lit côté serveur la page des organismes à vérifier aujourd'hui (couverture.a_verifier) et la compare au dernier passage, sans IA : `inchange` = rien de nouveau, organisme marqué vérifié, PAS de recherche web ; `nouveautes` = nouveaux liens à traiter comme candidats (dater et résumer avec echo_lire_pages), organisme marqué vérifié ; `a_chercher` = première lecture ou page illisible : faire la recherche web ciblée habituelle ; `reporte` = rien à faire aujourd'hui (budget de recherches atteint). À appeler une fois par édition, avant les recherches de couverture.",
      inputSchema: z.object({}),
    },
    async () => {
      const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
      if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
      const res = await verifierOrganismes(tenant.id, rows[0].data);
      return text({ organismes: res, a_chercher: res.filter((x) => x.statut === "a_chercher").map((x) => x.nom),
        regle: "Recherche web ciblée seulement pour les organismes de `a_chercher` (le budget collecte.couverture_max est déjà appliqué), aucune pour `reporte`. Les organismes `inchange` et `nouveautes` sont déjà marqués vérifiés : ne pas les repasser dans organismes_verifies." });
    },
  );

  server.registerTool(
    "echo_surveiller_sources",
    {
      title: "Lire les sources primaires (registre des entreprises, pages surveillées)",
      description: "Sans IA ni recherche web, côté serveur : (1) `registre` : établissements créés ou fermés récemment sous le nom d'un concurrent du dossier d'entreprise (base SIRENE via l'API publique recherche-entreprises), avec la proximité des implantations du client ; (2) `pages` : nouveaux liens apparus sur les pages surveillées du dossier d'entreprise (offres ou actualités de concurrents, dossiers législatifs). Chaque nouveauté n'est rendue qu'une fois. À appeler une fois par édition, après echo_lire_flux.",
      inputSchema: z.object({}),
    },
    async () => {
      const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
      if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
      const res = await surveillerPrimaires(tenant.id, rows[0].data);
      return text({ ...res,
        regle: "Registre : chaque mouvement est un fait daté et officiel (source = fiche de l'annuaire des entreprises). Une ouverture d'un concurrent près d'une implantation (proximite non vide) est au moins « risque · moyen ». Vérifier avant d'affirmer : un nouvel établissement peut être un transfert ou un changement d'adresse ; le dire « à confirmer » si rien d'autre ne le confirme. Pages : les liens `nouveaux` sont des candidats comme les articles de flux (les dater et résumer avec echo_lire_pages). `premiere_lecture` = point de départ enregistré, rien à signaler." });
    },
  );

  server.registerTool(
    "echo_reprendre_edition",
    {
      title: "Reprendre l'édition du jour pour un destinataire",
      description: "Envoi immédiat à un destinataire qui n'a encore rien reçu aujourd'hui : met en page, sans nouvelle collecte ni analyse, les articles de l'édition du jour qui relèvent de ses thèmes, avec l'essentiel déjà rédigé. Si l'envoi par le serveur est actif, le mail part directement et s'inscrit dans l'historique (envoye = true : rien d'autre à faire que le journal). Sinon, renvoie objet, html et texte à envoyer tels quels avec Gmail ; après l'envoi réussi, rappeler l'outil avec confirmer = true pour l'inscrire dans l'historique.",
      inputSchema: z.object({ destinataire_email: z.string().email(), prenom: z.string().optional(), confirmer: z.boolean().default(false) }),
    },
    async ({ destinataire_email, prenom, confirmer }) => {
      const rows = (await sql()`SELECT data FROM configs WHERE tenant_id = ${tenant.id} AND statut = 'publie' ORDER BY version DESC LIMIT 1`) as { data: Record<string, any> }[];
      if (!rows.length) return text({ erreur: "Aucune configuration publiée pour ce client." });
      const email = destinataire_email.trim().toLowerCase();
      const r = await reprendreEdition(tenant.id, rows[0].data, email);
      if ("erreur" in r) return text(r);
      if (r.deja_recu && !confirmer) return text({ erreur: `${email} a déjà reçu ${r.deja_recu} article(s) aujourd'hui : faire une édition normale (nouveautés seulement) pour lui.` });
      if (!r.donnees.articles.length) return text({ erreur: "Aucun article de l'édition du jour ne relève de ses thèmes : faire une édition normale pour lui." });
      if (confirmer) return text({ inscrit: true, articles: await confirmerReprise(tenant.id, email, r.donnees.articles) });
      const out = await composer({ mode: "reel", destinataire_email: email, prenom, essentiel: r.donnees.essentiel, articles: r.donnees.articles as EntreeMail["articles"], decisions: r.donnees.decisions as EntreeMail["decisions"], dossiers: r.donnees.dossiers as EntreeMail["dossiers"], suivis: r.donnees.suivis as EntreeMail["suivis"], recap: r.donnees.recap as EntreeMail["recap"] });
      const mail = JSON.parse(out.content[0].text) as Record<string, any>;
      if (mail.erreur) return out;
      // Envoi par le serveur actif : la reprise part directement et s'inscrit dans l'historique, sans que Claude recopie le mail.
      const etat = await lireEnvoi(tenant.id);
      if (etat.actif) {
        const envoi = await envoyerMail(tenant.id, tenant.nom, { a: email, objet: mail.objet, html: mail.html, texte: mail.texte, mode: "reel" }, etat);
        if (envoi.envoye) {
          const inscrits = await confirmerReprise(tenant.id, email, r.donnees.articles);
          return text({ a: email, objet: mail.objet, envoye: true, par: "serveur", inscrit: true, articles: inscrits, essentiel_repris_de: r.lecteur_modele, apres_envoi: "Déjà envoyé et inscrit : ne pas rappeler avec confirmer, ne rien envoyer avec Gmail ; enregistrer le compte rendu avec echo_journaliser_execution." });
        }
        return text({ ...mail, envoye: false, repli: "gmail", raison: envoi.erreur, articles: r.donnees.articles.length, essentiel_repris_de: r.lecteur_modele, apres_envoi: "Envoi par le serveur en échec : envoyer avec Gmail, puis rappeler echo_reprendre_edition avec confirmer = true, puis echo_journaliser_execution." });
      }
      return text({ ...mail, articles: r.donnees.articles.length, essentiel_repris_de: r.lecteur_modele, apres_envoi: "Après l'envoi Gmail réussi : rappeler echo_reprendre_edition avec confirmer = true, puis echo_journaliser_execution." });
    },
  );
}
