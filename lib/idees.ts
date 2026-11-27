import { sql } from "./db";

/**
 * Idées d'amélioration des performances d'Echo (coût, vitesse, qualité), propres au produit et non à un client.
 * Visibles et modifiables par le super-administrateur seulement, en bas du tableau de bord.
 */
export type Statut = "a_etudier" | "retenue" | "ecartee" | "faite";
export const STATUTS: Record<Statut, string> = { a_etudier: "À étudier", retenue: "Retenue", ecartee: "Écartée", faite: "Faite" };
export type Idee = { id: number; titre: string; detail: string | null; origine: string; statut: Statut; created_at: string };

/** Idées proposées par Claude lors de l'optimisation du 27 novembre 2026, versées une fois. */
const DEPART: { titre: string; detail: string }[] = [
  { titre: "Espacer les recherches web peu productives",
    detail: "C'est le plus gros gisement restant : au test du 27/11, 17 recherches de thèmes et aucune avec un résultat récent. Lancer un jour sur deux celles qui ne rapportent rien depuis plusieurs éditions, en gardant les priorités hautes chaque jour. Réduit la couverture : à décider." },
  { titre: "Faire envoyer les mails par le serveur",
    detail: "Aujourd'hui Claude recopie le HTML complet de chaque mail dans Gmail. Un envoi par le serveur (boîte d'envoi dédiée) supprimerait ce coût à chaque destinataire." },
  { titre: "API Claude par client pour la commercialisation",
    detail: "Le serveur appelle lui-même l'API Claude pour chaque client : crédits API mensuels du forfait Max, traitement par lots (moitié prix) et mise en cache des consignes et du dossier d'entreprise." },
];

export async function semer() {
  for (const d of DEPART)
    await sql()`INSERT INTO idees (titre, detail, origine) SELECT ${d.titre}, ${d.detail}, 'claude' WHERE NOT EXISTS (SELECT 1 FROM idees WHERE titre = ${d.titre})`;
}

export async function listeIdees(): Promise<Idee[]> {
  return (await sql()`SELECT id, titre, detail, origine, statut, created_at FROM idees
    ORDER BY CASE statut WHEN 'a_etudier' THEN 0 WHEN 'retenue' THEN 1 WHEN 'faite' THEN 2 ELSE 3 END, created_at DESC`) as Idee[];
}
