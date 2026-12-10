import test from "node:test";
import assert from "node:assert/strict";
import { rendreMail } from "../lib/mail.ts";

const U = "https://audiologie-demain.com/assises-face-et-cou";
const base = () => ({
  entreprise: "Ideal Audition", identite: { nom_agent: "Echo", sous_titre: "Veille sectorielle" }, ordreThemes: ["Prescripteurs et parcours patient", "Recherche et santé auditive"],
  mode: "reel", prenom: "Dan", role: "Administrateur", dateLongue: "mardi 8 décembre 2026", dateObjet: "mardi 8 décembre",
  essentiel: [
    { sujet: "PLFSS : 49.3 attendu aujourd'hui", texte: "Retour en séance, 49.3 attendu sur la première partie.", change: "La taxe de 3,6 % dépendra du texte retenu.", impact: "risque", source: "LCP", url: "https://lcp.fr/a", dossier: "PLFSS 2027" },
    { sujet: "Assises de Cannes", texte: "36 heures d'audioprothèse fin janvier.", change: "Un accès direct aux ORL prescripteurs.", impact: "opportunite", source: "Audiologie Demain", url: U },
  ],
  decisions: [{ titre: "Désigner la délégation pour les Assises de Cannes et l'inscrire.", responsable: "Réseau / Direction", echeance: "avant le 28 janvier", enjeu: "Enjeu non affiché", url: U + "/" }],
  suivis: [
    { dossier: "PLFSS 2027", fait: "Retour du texte en séance ce 8 décembre.", source: "LCP", date: "8 décembre", url: "https://lcp.fr/a" },
    { dossier: "PPL Ordre des audioprothésistes", fait: "Texte enregistré au Sénat sous le n° 226.", source: "Sénat", date: "8 décembre" },
  ],
  agenda: [{ quand: "Aujourd'hui", libelle: "Nouvelle lecture en séance", dossier: "PLFSS 2027" }],
  articles: [
    { theme: "Prescripteurs et parcours patient", titre: "Assises Face et Cou à Cannes", url: U, source: "Audiologie Demain", impact_type: "opportunite", impact_niveau: "faible",
      resume: "Les 29es Assises réunissent dix disciplines.", pour_entreprise: "Occasion de rencontrer des ORL prescripteurs.", action: "Décider qui représentera le groupe et l'inscrire." },
    { theme: "Recherche et santé auditive", titre: "Thérapie génique OTOF", url: "https://hhm.org/otof", source: "Hearing Health Matters", impact_type: "info", resume: "Un essai chinois." },
  ],
});
const fois = (s, mot) => s.split(mot).length - 1;

test("une information par endroit : ni action ni enjeu redits dans la fiche", () => {
  const { html, texte, objet } = rendreMail(base());
  assert.equal(objet, "Echo | Veille Ideal Audition du mardi 8 décembre · PLFSS : 49.3 attendu aujourd'hui");
  for (const t of [html, texte]) {
    assert.equal(fois(t, "Décider qui représentera le groupe"), 0, "action de la fiche déjà dans les décisions");
    assert.equal(fois(t, "Occasion de rencontrer des ORL prescripteurs"), 0, "enjeu déjà dans l'essentiel");
    assert.equal(fois(t, "Désigner la délégation"), 1);
    assert.equal(fois(t, "Enjeu non affiché"), 0);
    assert.equal(fois(t, "Retour du texte en séance"), 0, "dossier déjà dans l'essentiel");
    assert.equal(fois(t, "n° 226"), 1);
    assert.ok(!/Pour vous|POUR VOUS|faire cette semaine|FAIRE CETTE SEMAINE|sommaire/i.test(t.replace(/Utile pour vous/g, "")));
  }
  assert.ok(html.indexOf("L'essentiel du jour") < html.indexOf("Décisions attendues"));
  assert.ok(html.indexOf("Décisions attendues") < html.indexOf("Ça avance"));
  assert.ok(html.indexOf("Ça avance") < html.indexOf("Échéances"));
  assert.ok(html.includes("Ce que ça change") && html.includes("Veille sectorielle") && html.includes("Panorama du secteur"));
});

test("ancien format de données : rien ne se perd", () => {
  const d = base();
  d.essentiel = [{ sujet: "Assises de Cannes", texte: "Fin janvier : décider d'une délégation." }];
  d.decisions = [{ titre: "Désigner une délégation", responsable: "Réseau / Direction", echeance: "28 janvier 2027" }];
  const { html, texte } = rendreMail(d);
  for (const t of [html, texte]) {
    assert.equal(fois(t, "Décider qui représentera le groupe"), 1, "sans lien avec une décision, l'action reste dans la fiche");
    assert.equal(fois(t, "Occasion de rencontrer des ORL prescripteurs"), 1);
    assert.equal(fois(t, "Retour du texte en séance"), 1);
  }
  assert.ok(!html.includes("Ce que ça change"));
});

test("sans essentiel ni décision : le mail se compose", () => {
  const d = base(); d.essentiel = []; d.decisions = []; d.suivis = []; d.agenda = []; d.role = null;
  const { html, objet } = rendreMail(d);
  assert.equal(objet, "Echo | Veille Ideal Audition du mardi 8 décembre");
  assert.ok(html.includes("À faire&nbsp;:") && !html.includes("Décisions attendues"));
});
