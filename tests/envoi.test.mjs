import test from "node:test";
import assert from "node:assert/strict";
import * as e from "../lib/envoi-reglages.ts";

const form = (o) => (k) => String(o[k] ?? "");

test("préréglage Gmail appliqué aux champs vides", () => {
  const r = e.depuisFormulaire(form({ mode: "serveur", fournisseur: "gmail", utilisateur: " dan@gmail.com " }));
  assert.equal(r.hote, "smtp.gmail.com");
  assert.equal(r.port, 465);
  assert.equal(r.securite, "ssl");
  assert.equal(r.utilisateur, "dan@gmail.com");
  assert.equal(r.limite_jour, 400);
  assert.deepEqual(e.problemes(r, true), []);
});

test("champs saisis prioritaires sur le préréglage", () => {
  const r = e.depuisFormulaire(form({ mode: "serveur", fournisseur: "brevo", hote: "SMTP.Exemple.fr", port: "2525", securite: "starttls", utilisateur: "u", expediteur_adresse: "echo@exemple.fr", limite_jour: "50" }));
  assert.equal(r.hote, "smtp.exemple.fr");
  assert.equal(r.port, 2525);
  assert.equal(r.limite_jour, 50);
  assert.deepEqual(e.problemes(r, true), []);
});

test("problèmes détectés", () => {
  const r = e.depuisFormulaire(form({ mode: "serveur", fournisseur: "manuel", port: "25" }));
  const p = e.problemes(r, false).join(" ");
  assert.match(p, /Serveur SMTP/);
  assert.match(p, /port 25/);
  assert.match(p, /Identifiant/);
  assert.match(p, /Mot de passe/);
});

test("Gmail impose l'adresse de l'identifiant comme expéditeur", () => {
  const r = e.depuisFormulaire(form({ mode: "serveur", fournisseur: "gmail", utilisateur: "dan@gmail.com", expediteur_adresse: "echo@ideal-audition.fr" }));
  assert.match(e.problemes(r, true).join(" "), /n'accepte que l'adresse/);
});

test("mode par défaut : Claude ; expéditeur nettoyé", () => {
  assert.equal(e.depuisFormulaire(form({})).mode, "claude");
  const r = { ...e.DEFAUT, utilisateur: "dan@gmail.com", expediteur_nom: 'Echo "IA"\r\nBcc: x' };
  assert.deepEqual(e.expediteur(r, "Echo"), { name: "Echo  IA   Bcc: x", address: "dan@gmail.com" });
  assert.equal(e.expediteur({ ...e.DEFAUT, utilisateur: "a@b.fr" }, "Echo – Client").name, "Echo – Client");
});

test("erreurs SMTP lisibles", () => {
  assert.match(e.erreurLisible(Object.assign(new Error("Invalid login: 535-5.7.8"), { code: "EAUTH" })), /mot de passe/);
  assert.match(e.erreurLisible(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNECTION" })), /injoignable/);
});

test("mode préparation : seules les adresses d'essai passent", async () => {
  const p = await import("../lib/preparation.ts");
  delete process.env.ECHO_PREPARATION_ADRESSES;
  assert.equal(p.enPreparation(), false);
  assert.equal(p.refusPreparation("lecteur@exemple.fr"), null);
  process.env.ECHO_PREPARATION_ADRESSES = " Dan@Gmail.com, test@exemple.fr ";
  assert.equal(p.enPreparation(), true);
  assert.deepEqual(p.adressesPreparation(), ["dan@gmail.com", "test@exemple.fr"]);
  assert.equal(p.refusPreparation("DAN@gmail.com"), null);
  assert.match(p.refusPreparation("laurent@hotmail.com"), /Mode préparation/);
  delete process.env.ECHO_PREPARATION_ADRESSES;
});
