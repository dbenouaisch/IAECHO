import test from "node:test";
import assert from "node:assert/strict";
import * as p from "../lib/porte-iamdm.ts";

test("le rôle reçu d'IAMDM donne le profil d'Echo", () => {
  assert.deepEqual(p.profilDepuisRole("administrateur"), { role: "super" });
  assert.deepEqual(p.profilDepuisRole("utilisateur"), { role: "client", droits: "lecture" });
  // IAMDM ne transmet un rôle « tout le réseau » qu'aux personnes du Siège : les centres reçoivent le rôle « par centre ».
  assert.deepEqual(p.profilDepuisRole("utilisateur_siege"), { role: "client", droits: "lecture" });
  for (const inconnu of ["", "boutique", "Administrateur", "super"]) assert.equal(p.profilDepuisRole(inconnu), null, inconnu);
});

test("l'adresse d'entrée porte le retour déclaré, le défi et l'état", () => {
  const u = new URL(p.adresseEntree({ iamdm: "https://x.fr/", application: "echo", appUrl: "https://x.fr/echo", defi: "D", etat: "E" }));
  assert.equal(u.origin + u.pathname, "https://x.fr/entree/echo");
  assert.equal(u.searchParams.get("retour"), "https://x.fr/echo/api/auth/retour");
  assert.equal(u.searchParams.get("defi"), "D");
  assert.equal(u.searchParams.get("methode"), "S256");
  assert.equal(u.searchParams.get("etat"), "E");
});

test("l'adresse de sortie porte le suivi", () => {
  assert.equal(p.adresseSortie("https://x.fr", "echo", "S 1"), "https://x.fr/entree/echo/sortie?suivi=S+1");
});

test("revérification : au plus une fois par minute", () => {
  const t = new Date("2026-12-10T10:00:00Z");
  assert.equal(p.aReverifier(t, new Date(t.getTime() + 59_000)), false);
  assert.equal(p.aReverifier(t, new Date(t.getTime() + 60_000)), true);
});

test("issue d'une revérification : refus = fermer, panne = 15 minutes de tolérance", () => {
  const t = new Date("2026-12-10T10:00:00Z");
  const dans = (min) => new Date(t.getTime() + min * 60_000);
  assert.equal(p.issueDeVerification("ok", t, dans(500)), "mettre_a_jour");
  assert.equal(p.issueDeVerification("refuse", t, dans(1)), "fermer");
  assert.equal(p.issueDeVerification("injoignable", t, dans(15)), "garder");
  assert.equal(p.issueDeVerification("injoignable", t, dans(16)), "fermer");
});

test("la réponse d'IAMDM est contrôlée avant usage", () => {
  const bon = { compte: { id: 3, nom: "Anne", email: null }, role: "utilisateur", centres: [1], suivi: "s" };
  assert.ok(p.estEntree(bon));
  for (const ko of [null, {}, { ...bon, suivi: 4 }, { ...bon, compte: { nom: "x" } }, { ...bon, role: undefined }]) assert.ok(!p.estEntree(ko));
});

test("la suite après connexion reste dans Echo", () => {
  assert.equal(p.suiteSure("/admin/ideal-audition"), "/admin/ideal-audition");
  for (const ko of [null, "", "https://mal.fr", "//mal.fr", "/a\\b", "admin"]) assert.equal(p.suiteSure(ko), "/admin");
});

test("porte active : seules les sessions venues d'IAMDM et le secours « super » restent admises", () => {
  assert.equal(p.sessionAdmise(true, { role: "client", iamdm: true }), true);
  assert.equal(p.sessionAdmise(true, { role: "super", iamdm: true }), true);
  assert.equal(p.sessionAdmise(true, { role: "super", iamdm: false }), true);    // secours
  assert.equal(p.sessionAdmise(true, { role: "client", iamdm: false }), false);  // ancien compte d'Echo : gardé, mais n'ouvre plus rien
});

test("porte inactive (essai local, autre hébergement) : les anciennes sessions restent admises", () => {
  assert.equal(p.sessionAdmise(false, { role: "client", iamdm: false }), true);
  assert.equal(p.sessionAdmise(false, { role: "super", iamdm: false }), true);
});
