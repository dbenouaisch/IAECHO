/**
 * Consignes à Claude : fiches (où chaque consigne agit dans l'édition), contrôle de qualité sans IA,
 * effets constatés, historique par version et suggestions proposées par Echo.
 * Générique : aucun nom de client ici.
 */
import { sql } from "./db";
import { listes } from "./references";
import { sansAccents } from "./texte";

type Cfg = Record<string, any>;

export const ETAPES = [
  { n: 1, nom: "Comprendre", aide: "Qui vous êtes, pour juger chaque article de votre point de vue." },
  { n: 2, nom: "Chercher", aide: "Comment formuler les recherches web." },
  { n: 3, nom: "Trier et noter", aide: "Ce qui mérite d'entrer dans le mail." },
  { n: 4, nom: "Rédiger", aide: "Comment résumer, qualifier et présenter." },
  { n: 5, nom: "Récapituler", aide: "La semaine en bref, le jour du récap." },
] as const;

export type Fiche = { titre: string; etape: number; quand: string; effet: string; conseil: string; exemple?: string; essentielle?: boolean };

export const FICHES: Record<string, Fiche> = {
  contexte_entreprise: {
    titre: "Contexte de l'entreprise", etape: 1, essentielle: true,
    quand: "Lue par Claude avant d'analyser chaque article.",
    effet: "C'est à travers elle que Claude écrit « Enjeu pour l'entreprise » et propose une action. Sans contexte, l'analyse reste générale.",
    conseil: "Qui vous êtes, votre taille et vos implantations, qui lit le mail, vos concurrents, vos projets du moment et ce qui vous ferait réagir.",
    exemple: "Réseau de {implantations}, en croissance par ouvertures et rachats. Le mail est lu par la direction générale et les responsables de région. Concurrents : {concurrents}. Projets du moment : ouvrir 10 centres en 2027, recruter des audioprothésistes. Sujets sensibles : remboursement, prix d'achat des appareils, vente en ligne.",
  },
  recherche_web: {
    titre: "Recherche web", etape: 2,
    quand: "Pour chaque recherche web, au moment de formuler la requête.",
    effet: "Oriente les requêtes : sources à privilégier ou à éviter, pays, langue, période. Variables : {periode} et {thème}.",
    conseil: "Nommez les sources de confiance et celles à ignorer (sites commerciaux, contenus sponsorisés).",
    exemple: "Privilégier la presse professionnelle ({sources}), les sites officiels des organismes suivis ({organismes}) et les communiqués des fabricants. Ignorer les sites de vente, les comparateurs et les contenus sponsorisés. France d'abord ; une source étrangère seulement si elle annonce un fait qui touchera la France.",
  },
  criteres_pertinence: {
    titre: "Critères de pertinence", etape: 3, essentielle: true,
    quand: "À la notation de 1 à 5 de chaque article.",
    effet: "Décide ce qui passe le seuil et ce qui est écarté : le réglage le plus direct sur la longueur et la qualité du mail.",
    conseil: "Dites quoi garder et quoi écarter, et donnez des exemples de note 5 (change une décision) et de note 1 (sans intérêt pour vous).",
    exemple: "5 : décret ou décision de remboursement, mouvement d'un concurrent ({concurrents}) près d'un de nos centres, changement de prix d'un fournisseur. 3 : étude ou lancement produit qui change la pratique. 1 : conseil santé grand public, communiqué sans contenu, offre d'emploi.",
  },
  analyse_article: {
    titre: "Analyse d'un article", etape: 4,
    quand: "Pour chaque article retenu : résumé, impact et action.",
    effet: "Change la façon de résumer (longueur, vocabulaire), de qualifier l'impact et de formuler l'action suggérée.",
    conseil: "Précisez le style, les comparaisons attendues (avec vos concurrents) et ce qu'est une bonne action pour vous.",
    exemple: "Résumé factuel en 2 ou 3 phrases, sans jargon. Toujours dire si un concurrent ({concurrents}) est concerné et ce que cela change pour nous. L'action commence par un verbe, nomme qui agit (Direction, Réseau, Achats…) et ne se limite jamais à « surveiller ».",
  },
  essentiel_du_jour: {
    titre: "L'essentiel du jour", etape: 4,
    quand: "Pour rédiger le bloc en tête de mail, après la sélection des articles.",
    effet: "Fixe le ton et la forme des 3 à 5 points que les dirigeants lisent en premier.",
    conseil: "Précisez le lecteur visé et la longueur d'un point. Chaque point dit le fait puis ce qu'il change ; l'action va dans « Décisions attendues ».",
    exemple: "Pour la direction : 3 points au plus, 25 mots au plus chacun, le plus important d'abord ; le fait chiffré, puis ce que ça change pour nous.",
  },
  recap_semaine: {
    titre: "Récap de la semaine", etape: 5,
    quand: "Le jour du récap seulement (Planning et réglages), à partir de la semaine écoulée.",
    effet: "Définit « La semaine en bref » : tendances de fond et échéances datées.",
    conseil: "Demandez 2 à 4 tendances, les échéances « date : événement » et, si vous le voulez, ce qu'il faut surveiller la semaine suivante.",
    exemple: "2 à 4 tendances de fond de la semaine, chacune en une phrase avec ce qu'elle change pour nous. Puis les échéances des 15 prochains jours au format « date : événement ». Finir par un point à surveiller la semaine prochaine.",
  },
  portail: {
    titre: "Portail : titre du jour et chiffres", etape: 4,
    quand: "À la fin de chaque édition réelle, pour l'accueil du portail.",
    effet: "Donne le ton de la grande phrase d'accueil et dit quels chiffres publics relever dans les articles. Sans effet sur le mail.",
    conseil: "Dites le ton voulu, à qui la phrase s'adresse et quels chiffres comptent pour vos équipes. Aucun chiffre interne n'est jamais affiché.",
    exemple: "Titre conquérant, en « nous ». Jour calme : une occasion à saisir. Chiffres du marché et du métier d'abord.",
  },
};

/** Consigne du portail, appliquée tant que le client n'a pas écrit la sienne (clé `portail`). */
export const PORTAIL_DEFAUT = "Titre du jour : une seule phrase de 160 caractères au plus, conquérante et positive, écrite en « nous » pour tout le réseau. Elle dit ce que nous savons avant les autres ou notre prochain rendez-vous, même quand le sujet est une contrainte. Un jour calme, elle met en avant une occasion à saisir (formation, événement, nouveauté utile). Jamais de chiffre interne, de consigne, de nom de personne, ni les mots « risque » ou « menace ». Chiffres : pour chaque article, le chiffre public le plus parlant, tel qu'il est écrit dans la source. En priorité les chiffres du marché et du métier (nombre de professionnels, de patients, croissance du secteur), puis ceux du remboursement et des concurrents. Rien si l'article n'a pas de chiffre marquant ; jamais d'estimation.";

export const GENERIQUE: Omit<Fiche, "titre"> = {
  etape: 4,
  quand: "À l'analyse et à la rédaction de chaque édition.",
  effet: "S'impose à Claude en plus des autres consignes : ton, sujets à suivre de près, formulations à éviter…",
  conseil: "Une consigne par sujet, à l'impératif.",
};

export const MODELES = [
  { titre: "Ton de rédaction", aide: "Vouvoiement, sans anglicisme, phrases courtes pour des dirigeants pressés.", texte: "Écris pour des dirigeants pressés : phrases courtes, vouvoiement, aucun anglicisme ni jargon technique non expliqué. Pas de formule creuse (« dans un contexte de… », « il convient de… »)." },
  { titre: "Sujets à ne jamais manquer", aide: "Toujours au moins « info · moyen », même si l'article est court.", texte: "Ces sujets sont toujours au moins « info · moyen », même dans un article court : [SUJET 1], [SUJET 2], [SUJET 3]." },
  { titre: "Ce qu'il ne faut pas écrire", aide: "Mentions, chiffres ou formulations à éviter dans le mail.", texte: "Ne jamais citer [MENTION À ÉVITER]. Ne jamais donner de chiffre qui ne figure pas dans l'article. Ne pas commenter la politique au-delà de ce qui touche directement l'entreprise." },
] as const;

/** Titre lisible d'une consigne. */
export const titreDe = (cle: string, cfg?: Cfg) => FICHES[cle]?.titre ?? cfg?.consignes_titres?.[cle] ?? (cle.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));
/** Clé technique tirée d'un titre en clair (« Ton de rédaction » → ton_de_redaction). */
export const cleDe = (titre: string) => sansAccents(titre).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);

export { qualite, type Point, type Qualite } from "./qualite-consignes";

/** Renvois disponibles, avec leur nombre d'éléments, pour les boutons « Insérer ». */
export function renvois(cfg: Cfg) {
  const l = listes(cfg);
  const imp = (cfg?.entreprise?.implantations ?? []) as unknown[];
  return [
    { cle: "concurrents", n: l.concurrents.length },
    { cle: "implantations", n: imp.length },
    { cle: "fournisseurs", n: l.fournisseurs.length },
    { cle: "partenaires", n: l.partenaires.length },
    { cle: "organismes", n: l.organismes.length },
    { cle: "sources", n: l.sources.length },
  ];
}

export type Version = { version: number; statut: string; date: string; texte: string | null };

/** Versions où chaque consigne a changé (de la plus récente à la plus ancienne), 6 par consigne au plus. */
export async function historiques(tenantId: number): Promise<Record<string, Version[]>> {
  const rows = (await sql()`SELECT version, statut, created_at, data->'consignes' AS c FROM configs WHERE tenant_id = ${tenantId} ORDER BY version ASC`) as { version: number; statut: string; created_at: string; c: Record<string, string> | null }[];
  const out: Record<string, Version[]> = {};
  const precedent: Record<string, string | null> = {};
  for (const r of rows) {
    const c = r.c ?? {};
    for (const k of new Set([...Object.keys(c), ...Object.keys(precedent)])) {
      const v = typeof c[k] === "string" && c[k].trim() ? c[k].trim() : null;
      if (v !== (precedent[k] ?? null)) (out[k] ??= []).push({ version: r.version, statut: r.statut, date: new Date(r.created_at).toISOString(), texte: v });
      precedent[k] = v;
    }
  }
  for (const k of Object.keys(out)) out[k] = out[k].reverse().slice(0, 6);
  return out;
}

/** Effet des critères sur les dernières éditions réelles : articles lus, retenus, écartés pour note trop basse, « hors sujet ». */
export async function effets(tenantId: number, n = 5) {
  const [ex, av] = await Promise.all([
    sql()`SELECT articles_collectes, articles_retenus, details FROM executions WHERE tenant_id = ${tenantId} AND mode = 'reel' AND statut = 'succes' ORDER BY created_at DESC LIMIT ${n}`,
    sql()`SELECT count(*)::int AS n FROM avis WHERE tenant_id = ${tenantId} AND valeur = 'hors_sujet' AND updated_at > now() - interval '7 days'`,
  ]) as [{ articles_collectes: number | null; articles_retenus: number | null; details: Cfg | null }[], { n: number }[]];
  if (!ex.length) return null;
  const lus = ex.reduce((s, e) => s + (e.articles_collectes ?? 0), 0);
  const retenus = ex.reduce((s, e) => s + (e.articles_retenus ?? 0), 0);
  const notes = ex.reduce((s, e) => s + Number(e.details?.rejets?.note_insuffisante ?? 0), 0);
  return { editions: ex.length, lus, retenus, taux: lus ? Math.round((100 * retenus) / lus) : null, note_insuffisante: notes, hors_sujet: av[0]?.n ?? 0 };
}

/* ——— Suggestions proposées par Echo ——— */
export type Suggestion = { id: number; cle: string; texte: string; raison: string | null; created_at: string };

export async function suggestionsOuvertes(tenantId: number): Promise<Suggestion[]> {
  return (await sql()`SELECT id::int, cle, texte, raison, created_at FROM consigne_suggestions WHERE tenant_id = ${tenantId} AND statut = 'proposee' ORDER BY created_at DESC LIMIT 10`) as Suggestion[];
}

/** Enregistre une suggestion d'Echo. Pas de doublon, rien qui ait été ignoré depuis 60 jours, 5 en attente au plus. */
export async function proposerSuggestion(tenantId: number, s: { cle: string; texte: string; raison?: string }) {
  const q = sql();
  const cle = cleDe(s.cle) || "criteres_pertinence";
  const texte = s.texte.trim().slice(0, 400);
  if (texte.length < 8) return { ok: false, message: "Texte trop court." };
  const dup = (await q`SELECT statut FROM consigne_suggestions WHERE tenant_id = ${tenantId} AND lower(texte) = lower(${texte})
    AND (statut <> 'ignoree' OR traite_le > now() - interval '60 days') LIMIT 1`) as { statut: string }[];
  if (dup.length) return { ok: false, message: dup[0].statut === "ignoree" ? "Le client a ignoré cette suggestion : ne pas la reproposer." : "Suggestion déjà faite." };
  const n = ((await q`SELECT count(*)::int AS n FROM consigne_suggestions WHERE tenant_id = ${tenantId} AND statut = 'proposee'`) as { n: number }[])[0].n;
  if (n >= 5) return { ok: false, message: "Déjà 5 suggestions en attente de réponse du client : ne rien ajouter." };
  await q`INSERT INTO consigne_suggestions (tenant_id, cle, texte, raison) VALUES (${tenantId}, ${cle}, ${texte}, ${s.raison?.trim().slice(0, 300) || null})`;
  return { ok: true, message: "Suggestion proposée au client dans la console (Consignes à Claude)." };
}

export async function traiterSuggestion(tenantId: number, id: number, statut: "acceptee" | "ignoree") {
  const r = (await sql()`UPDATE consigne_suggestions SET statut = ${statut}, traite_le = now() WHERE id = ${id} AND tenant_id = ${tenantId} AND statut = 'proposee' RETURNING cle, texte`) as { cle: string; texte: string }[];
  return r[0] ?? null;
}

/** Ajoute une phrase à une consigne, sans la répéter si elle y figure déjà. */
export function ajouterPhrase(actuel: string | undefined, phrase: string): string {
  const a0 = String(actuel ?? "").trim();
  if (a0.toLowerCase().includes(phrase.trim().toLowerCase())) return a0;
  return a0 ? `${a0}\n${phrase.trim()}` : phrase.trim();
}
