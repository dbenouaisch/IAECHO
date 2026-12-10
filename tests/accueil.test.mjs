import test from "node:test";
import assert from "node:assert/strict";
import * as a from "../lib/accueil-regles.ts";

const art = (titre, type, niveau, url = null) => ({ titre, url, impact_type: type, impact_niveau: niveau, dossier_id: 1 });

test("un article inscrit plusieurs fois ne compte qu'une fois", () => {
  const l = [art("A", "risque", "fort", "https://x/a"), art("A bis", "risque", "fort", "https://x/a"), art("b", "info", "faible"), art("B", "info", "faible")];
  assert.equal(a.sansRepetition(l).length, 2);
});

test("niveau d'un dossier : le plus haut niveau de vigilance", () => {
  assert.deepEqual(a.niveauDossier([]), { niveau: "calme", cases: 0, articles: 0, forts: 0, moyens: 0 });
  assert.equal(a.niveauDossier([art("a", "info", "fort"), art("b", "opportunite", "moyen")]).niveau, "calme");
  const moyen = a.niveauDossier([art("a", "risque", "moyen"), art("b", null, null)]);
  assert.equal(moyen.niveau, "suivre"); assert.equal(moyen.cases, 3); assert.equal(moyen.articles, 2);
  assert.equal(a.niveauDossier([art("a", "risque", "faible")]).cases, 1);
  const fort = a.niveauDossier([art("a", "risque", "moyen"), art("b", "risque", "fort")]);
  assert.equal(fort.niveau, "haute"); assert.equal(fort.cases, 5);
});

test("phrase d'un dossier", () => {
  assert.equal(a.phraseDossier(a.niveauDossier([]), 7), "Aucun article cette semaine.");
  assert.equal(a.phraseDossier(a.niveauDossier([]), 30), "Aucun article sur 30 jours.");
  assert.equal(a.phraseDossier(a.niveauDossier([art("a", "risque", "fort"), art("b", "info", "faible")]), 7), "2 articles, dont 1 de niveau fort.");
  assert.equal(a.phraseDossier(a.niveauDossier([art("a", "info", "faible")]), 7), "1 article, rien de marquant.");
});

test("rendez-vous : à venir seulement, dans l'ordre, avec le compte à rebours", () => {
  const r = a.rendezVous([
    { date: "2026-12-15", libelle: "Arrêtés", dossier: "Remboursement" },
    { date: "2026-12-01", libelle: "Passé", dossier: "Ordre" },
    { date: "2026-12-10", libelle: "Aujourd'hui", dossier: "X" },
    { date: "pas une date", libelle: "?", dossier: "X" },
    { date: "2026-12-11", libelle: "Censure", dossier: "PLFSS" },
  ], "2026-12-10");
  assert.deepEqual(r.map((x) => [x.libelle, x.jours]), [["Aujourd'hui", 0], ["Censure", 1], ["Arrêtés", 5]]);
  assert.equal(a.compte(0), "Jour J"); assert.equal(a.compte(5), "J-5");
  assert.equal(a.dateCourte("2026-12-15"), "15 déc.");
});

test("titre du jour par défaut : seulement des faits connus", () => {
  const rv = { date: "2026-12-11", libelle: "Motions de censure", dossier: "PLFSS", jours: 1 };
  assert.equal(a.titreParDefaut(["Remboursement 2027"], rv), "Une longueur d'avance : Remboursement 2027 en priorité haute, prochain rendez-vous demain.");
  assert.equal(a.titreParDefaut([], { ...rv, date: "2026-12-15", jours: 5 }), "Tout est sous contrôle. Prochain rendez-vous le 15 décembre : Motions de censure.");
  assert.equal(a.titreParDefaut([], null), "Tout est sous contrôle. Echo veille pour le réseau.");
});

test("prénom du compte", () => {
  assert.equal(a.prenom("Yaël Benouaisch"), "Yaël");
  assert.equal(a.prenom("  "), null);
  assert.equal(a.prenom("illan.rh@ideal-audition.fr"), null);
  assert.equal(a.prenom(undefined), null);
});

test("recommandations par équipe : une proposition partagée compte pour chaque équipe", () => {
  assert.deepEqual(a.parEquipe(["Réseau / Marketing", "RH", "Direction / Réseau", null, "RH / RH"]), [
    { equipe: "Réseau", n: 2 }, { equipe: "RH", n: 2 }, { equipe: "Direction", n: 1 }, { equipe: "Marketing", n: 1 },
  ]);
});

test("bruit écarté", () => {
  assert.equal(a.bruit(70, 3), 96);
  assert.equal(a.bruit(0, 0), null);
});
