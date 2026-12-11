import test from "node:test";
import assert from "node:assert/strict";
import { motsSimples, sansAccents } from "../lib/texte.ts";

// Les anciennes copies, recopiées telles qu'elles étaient dans le code, pour prouver que le résultat ne change pas.
const ancienNorm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ancienNormPrefiltre = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const ancienSansAccents = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");

const EXEMPLES = ["Équipe Idéal Audition", "  L'Ouïe Magazine — n° 226 ", "ÇA AVANCE !", "Œuvre cœur ß İstanbul", "100 % Santé", "", "über-Prothèse/Nantes", "déjà-vu… «Cannes»"];

test("motsSimples donne exactement le résultat des anciennes copies", () => {
  for (const s of EXEMPLES) {
    assert.equal(motsSimples(s), ancienNorm(s), s);
    assert.equal(motsSimples(s), ancienNormPrefiltre(s), s);
  }
  assert.equal(motsSimples(null), ancienNormPrefiltre(null));
  assert.equal(motsSimples(undefined), ancienNormPrefiltre(undefined));
});

test("sansAccents donne exactement le résultat des anciennes copies", () => {
  for (const s of EXEMPLES) assert.equal(sansAccents(s), ancienSansAccents(s), s);
  assert.equal(sansAccents("Équipe"), "Equipe");
});
