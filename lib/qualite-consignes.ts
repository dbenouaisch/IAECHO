/** Contrôle de qualité d'une consigne, sans IA ni base : utilisable dans la page (en direct) comme sur le serveur. */
import { sansAccents } from "./texte";

export type Point = { ok: boolean; texte: string };
export type Qualite = { score: number; niveau: "vide" | "a_enrichir" | "solide"; points: Point[]; mots: number };

const mots = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const a = (re: RegExp, t: string) => re.test(sansAccents(t).toLowerCase());

/** Contrôle de qualité d'une consigne, sans IA : ce qui fait une consigne utile à Claude. */
export function qualite(cle: string, texte: string, concurrents: string[]): Qualite {
  const t = String(texte ?? "").trim();
  const n = mots(t);
  if (!t) return { score: 0, niveau: "vide", points: [], mots: 0 };
  const pts: Point[] = [];
  const check = (ok: boolean, oui: string, non: string) => pts.push({ ok, texte: ok ? oui : non });

  switch (cle) {
    case "contexte_entreprise":
      check(a(/lecteur|dirigeant|direction|associe|comite|lu par|lisent/, t), "Dit qui lit le mail", "Ne dit pas qui lit le mail (direction, réseau, achats…)");
      check(a(/\{implantations\}|\d+\s*(centres|sites|magasins|agences|points de vente|boutiques|cabinets)/, t), "Donne votre taille et vos implantations", "Ni taille ni implantations : insérez {implantations}");
      check(a(/\{concurrents\}|concurren/, t), "Nomme vos concurrents", "Ne nomme pas vos concurrents : insérez {concurrents}");
      check(a(/projet|ouverture|rachat|croissance|recrut|lancement|objectif|strategi|priorit/, t), "Cite vos projets du moment", "Aucun projet du moment (ouvertures, rachats, recrutements…)");
      check(n >= 50, "Assez développé pour situer l'entreprise", `Court (${n} mots) : 60 à 150 mots situent bien l'entreprise`);
      break;
    case "criteres_pertinence":
      check(a(/garder|retenir|pertinent|interess|important/, t), "Dit quoi garder", "Ne dit pas ce qui mérite d'être gardé");
      check(a(/ecart|exclu|ignorer|sans interet|pas pertinent|eviter/, t), "Dit quoi écarter", "Ne dit pas ce qu'il faut écarter");
      check(a(/(^|\W)5\s*[:=)-]|note\s*(de\s*)?5|5\/5|change une decision/, t), "Donne un exemple de note 5", "Pas d'exemple de note 5 (ce qui change une décision)");
      check(a(/(^|\W)[12]\s*[:=)-]|note\s*(de\s*)?[12]|[12]\/5/, t), "Donne un exemple de note basse", "Pas d'exemple de note 1 ou 2 (ce qui ne vous sert à rien)");
      break;
    case "essentiel_du_jour":
      check(a(/direction|dirigeant|lecteur|associe|comite|pour (la|le|les)/, t), "Dit pour qui l'écrire", "Ne dit pas pour qui l'écrire");
      check(a(/\d+\s*mots|court|bref|phrase/, t), "Fixe une longueur", "Ne fixe pas la longueur d'un point");
      check(a(/action|decision|echeance|a faire|finir par|terminer par/, t), "Demande l'action ou l'échéance", "Ne demande pas de finir par l'action ou l'échéance");
      check(a(/important|priorit|d'abord|ordre/, t), "Fixe l'ordre des points", "Ne dit pas dans quel ordre classer les points");
      break;
    case "recap_semaine":
      check(a(/tendance/, t), "Demande les tendances", "Ne demande pas de tendances de fond");
      check(a(/echeance|a venir|agenda|calendrier/, t), "Demande les échéances", "Ne demande pas les échéances à venir");
      check(a(/surveiller|semaine prochaine|semaine suivante|anticip|prospect/, t), "Regarde vers la semaine suivante", "Aucun regard sur la semaine suivante");
      break;
    case "analyse_article":
      check(a(/factuel|style|ton|jargon|phrase|court|concis/, t), "Fixe le style du résumé", "Ne fixe pas le style du résumé");
      check(a(/action|a faire|recommand/, t), "Dit ce qu'est une bonne action", "Ne dit pas ce qu'est une bonne action");
      check(a(/\{concurrents\}|concurren|compar/, t), "Demande la comparaison avec vos concurrents", "Ne demande pas de situer l'article face à vos concurrents");
      break;
    case "recherche_web":
      check(a(/source|site|privilegi|eviter|ignorer|confiance/, t), "Nomme des sources à privilégier ou à éviter", "Ne nomme aucune source à privilégier ou à éviter");
      check(a(/france|pays|langue|francais|europe|international/, t), "Précise le pays ou la langue", "Ne précise ni pays ni langue");
      break;
    default:
      check(n >= 8, "Assez précise pour être appliquée", "Trop courte pour être appliquée sans ambiguïté");
  }

  // Défauts communs à toutes les consignes.
  if (a(/json|format de (la )?reponse|reponds? (uniquement )?(en|au format)|\{\s*"/, t)) pts.push({ ok: false, texte: "Contient une consigne de format (JSON) de l'ancien système, ignorée par Echo : à supprimer" });
  const cites = concurrents.filter((nom) => nom.length >= 4 && t.toLowerCase().includes(nom.toLowerCase()));
  if (cites.length >= 3 && !t.includes("{concurrents}")) pts.push({ ok: false, texte: `Recopie ${cites.length} concurrents à la main : remplacez-les par {concurrents}` });
  if (n > 400) pts.push({ ok: false, texte: `Longue (${n} mots) : l'essentiel risque de se perdre` });

  const ok = pts.filter((p) => p.ok).length;
  const score = Math.max(1, Math.round((5 * ok) / Math.max(1, pts.length)));
  return { score, niveau: score >= 4 ? "solide" : "a_enrichir", points: pts.sort((x, y) => Number(x.ok) - Number(y.ok)).slice(0, 4), mots: n };
}

