import test from "node:test";
import assert from "node:assert/strict";
import * as c from "../lib/comptes-regles.ts";

test("identifiants acceptés et refusés", () => {
  for (const ok of ["yael", "prenom.nom", "illan.rh@ideal-audition.fr", "a-b_c+1"]) assert.ok(c.identifiantValide(ok), ok);
  for (const ko of ["ab", "Yael", "pré.nom", "a b", ".abc", "", "x".repeat(90)]) assert.ok(!c.identifiantValide(ko), ko);
});

test("normalisation : majuscules et espaces ignorés", () => {
  assert.equal(c.normaliser("  Yael.B@Ideal-Audition.fr "), "yael.b@ideal-audition.fr");
});

test("droits : toute valeur inconnue devient « lecture » (le plus prudent)", () => {
  assert.equal(c.droitsValides("modifier"), "modifier");
  assert.equal(c.droitsValides("lecture"), "lecture");
  assert.equal(c.droitsValides("admin"), "lecture");
  assert.equal(c.droitsValides(""), "lecture");
});

test("écriture : super et accès principal oui, consultation seule non", () => {
  assert.equal(c.peutModifier({ role: "super" }), true);
  assert.equal(c.peutModifier({ role: "client" }), true);
  assert.equal(c.peutModifier({ role: "client", droits: "modifier" }), true);
  assert.equal(c.peutModifier({ role: "client", droits: "lecture" }), false);
});

test("mot de passe d'un client : 10 caractères au moins", () => {
  assert.equal(c.MDP_MIN, 10);
});
