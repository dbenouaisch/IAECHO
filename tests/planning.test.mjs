import test from "node:test";
import assert from "node:assert/strict";
import * as p from "../lib/planning.ts";

// Semaine type : lundi 7 décembre 2026 … dimanche 13 décembre 2026.
const LUN = "2026-12-07", MER = "2026-12-09", JEU = "2026-12-10", VEN = "2026-12-11", SAM = "2026-12-12";
const quotidien = { nom: "Q", email: "q@x.fr", actif: true };
const lmv = { nom: "L", email: "l@x.fr", actif: true, planning: { mode: "perso", jours: ["ven", "lun", "mer"] } };
const hebdo = { nom: "H", email: "h@x.fr", actif: true, role: "DAF", themes: ["t2", "t1"], planning: { mode: "perso", jours: ["ven"] } };
const mardi = { nom: "M", email: "m@x.fr", actif: true, planning: { mode: "perso", jours: ["mar"] } };
const inactif = { nom: "I", email: "i@x.fr", actif: false, planning: { mode: "perso", jours: ["sam"] } };
const cfg = { planning: { actif: true, jours: ["lun", "mar", "mer", "jeu", "ven"], jour_recap: "ven" }, destinataires: [quotidien, lmv, hebdo, mardi, inactif] };

test("jour de la semaine et décalage", () => {
  assert.equal(p.jourDe(LUN), "lun");
  assert.equal(p.jourDe("2026-12-13"), "dim");
  assert.equal(p.decaler(LUN, -3), "2026-12-04");
  assert.equal(p.decaler("2026-03-29", 1), "2026-03-30"); // changement d'heure
  assert.equal(p.aujourdhuiParis(new Date("2026-12-07T23:30:00Z")), "2026-12-08");
});

test("jours d'un lecteur : général par défaut, perso triés", () => {
  assert.deepEqual(p.joursLecteur(cfg, quotidien), ["lun", "mar", "mer", "jeu", "ven"]);
  assert.deepEqual(p.joursLecteur(cfg, lmv), ["lun", "mer", "ven"]);
  assert.deepEqual(p.joursLecteur(cfg, { planning: { mode: "perso", jours: [] } }), ["lun", "mar", "mer", "jeu", "ven"]);
  assert.deepEqual(p.joursLecteur(cfg, { planning: { mode: "general", jours: ["sam"] } }), ["lun", "mar", "mer", "jeu", "ven"]);
});

test("lecteurs du jour", () => {
  const noms = (l) => l.map((d) => d.nom).join("");
  assert.equal(noms(p.lecteursDuJour(cfg, LUN).servis), "QL");
  assert.equal(noms(p.lecteursDuJour(cfg, LUN).nonServis), "HM");
  assert.equal(noms(p.lecteursDuJour(cfg, JEU).servis), "Q");
  assert.equal(noms(p.lecteursDuJour(cfg, VEN).servis), "QLH");
  assert.equal(noms(p.lecteursDuJour(cfg, SAM).servis), "");
  assert.equal(noms(p.lecteursDuJour({ ...cfg, planning: { ...cfg.planning, actif: false } }, LUN).servis), "");
});

test("jours manqués à rattraper", () => {
  assert.deepEqual(p.joursManques(cfg, quotidien, MER), []);
  assert.deepEqual(p.joursManques(cfg, quotidien, LUN), ["2026-12-05", "2026-12-06"]);
  assert.deepEqual(p.joursManques(cfg, lmv, MER), ["2026-12-08"]);
  assert.deepEqual(p.joursManques(cfg, hebdo, VEN), ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
  assert.equal(p.precedentEnvoi(cfg, hebdo, VEN), "2026-12-04");
  assert.equal(p.precedentEnvoi(cfg, quotidien, LUN), "2026-12-04");
});

test("récap : jour général si servi ce jour-là, sinon dernier jour de la semaine du lecteur", () => {
  assert.equal(p.recapAujourdhui(cfg, quotidien, VEN), true);
  assert.equal(p.recapAujourdhui(cfg, quotidien, JEU), false);
  assert.equal(p.recapAujourdhui(cfg, hebdo, VEN), true);
  assert.equal(p.recapAujourdhui(cfg, mardi, "2026-12-08"), true);
  assert.equal(p.recapAujourdhui(cfg, lmv, MER), false);
  assert.equal(p.recapAujourdhui({ ...cfg, planning: { ...cfg.planning, jour_recap: "non" } }, hebdo, VEN), false);
});

test("prochain envoi, union des jours, jours hors planning général", () => {
  assert.equal(p.prochainJour(cfg, hebdo, LUN), VEN);
  assert.equal(p.prochainJour(cfg, hebdo, VEN), "2026-12-18");
  assert.equal(p.prochainJour(cfg, hebdo, VEN, true), VEN);
  assert.equal(p.prochainJour(cfg, inactif, LUN), null);
  assert.deepEqual(p.unionJours(cfg), ["lun", "mar", "mer", "jeu", "ven"]);
  assert.deepEqual(p.joursHorsGeneral(cfg), []);
  const we = { ...cfg, destinataires: [quotidien, { ...inactif, actif: true }] };
  assert.deepEqual(p.joursHorsGeneral(we), ["sam"]);
});

test("libellés, groupes d'essentiel, saisie", () => {
  assert.equal(p.libelleRythme(cfg, quotidien), "Comme l'agent");
  assert.equal(p.libelleRythme(cfg, hebdo), "Hebdo, vendredi");
  assert.equal(p.libelleRythme(cfg, lmv), "lun, mer, ven");
  assert.equal(p.groupeEssentiel(hebdo, "2026-12-04"), "daf|t1+t2|2026-12-04");
  assert.equal(p.groupeEssentiel(quotidien, null), "sans-role|tous|jour");
  assert.deepEqual(p.planningPropre("perso", ["Ven", "lundi", "x"]), { mode: "perso", jours: ["lun", "ven"] });
  assert.equal(p.planningPropre("perso", []), null);
  assert.equal(p.planningPropre("general", ["ven"]), null);
  assert.equal(p.dateLisible("2026-12-01"), "mardi 1er décembre");
});

test("choix du rattrapage : jours manqués, thèmes, non reçus, tri par impact puis note, plafond", () => {
  const L = (id, jour, theme, url, niveau, score, dest = []) => ({ id, jour, theme, titre: "T" + id, url, score, impact_niveau: niveau, destinataires: dest });
  const lignes = [
    L(1, "2026-12-07", "A", "https://x.fr/a?utm_source=rss", "moyen", 4, ["q@x.fr"]),
    L(2, "2026-12-08", "A", "https://x.fr/b", "fort", 3, []),                 // en réserve
    L(3, "2026-12-08", "B", "https://x.fr/c", "fort", 5, ["q@x.fr"]),         // hors de ses thèmes
    L(4, "2026-12-09", "A", "https://x.fr/d", "faible", 5, ["q@x.fr"]),
    L(5, "2026-12-09", "A", "https://x.fr/a", "moyen", 4, ["h@x.fr"]),        // même article que 1, déjà reçu par lui
    L(6, "2026-12-04", "A", "https://x.fr/e", "fort", 5, ["q@x.fr"]),         // jour où il était servi
    L(7, "2026-12-10", "A", null, "moyen", 2, ["q@x.fr"]),
    L(8, "2026-12-10", "A", "https://x.fr/d/", "faible", 5, ["l@x.fr"]),      // même article que 4, autre ligne
  ];
  const o = { email: "H@x.fr", manques: p.joursManques(cfg, hebdo, VEN), themes: new Set(["A"]), max: 12 };
  assert.deepEqual(p.choisirRattrapage(lignes, o), [2, 7, 8]);
  assert.deepEqual(p.choisirRattrapage(lignes, { ...o, max: 1 }), [2]);
  assert.deepEqual(p.choisirRattrapage(lignes, { ...o, format: "essentiel" }), [2]);
  assert.deepEqual(p.choisirRattrapage(lignes, { ...o, themes: null }), [3, 2, 7, 8]);
  assert.deepEqual(p.choisirRattrapage(lignes, { ...o, manques: [] }), []);
});
