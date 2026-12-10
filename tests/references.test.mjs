import test from "node:test";
import assert from "node:assert/strict";
import "./ts-sans-extension.mjs";
const { resoudreTexte, controles, listes } = await import("../lib/references.ts");

const cfg = {
  entreprise: {
    concurrents: [{ nom: "Alpha" }, { nom: "Bravo" }],
    emetteurs: [
      { nom: "CNIL", importance: "Normale" },
      { nom: "Journal officiel", importance: "Haute" },
      { nom: "HAS", importance: "Haute" },
      { nom: "ARPP", importance: "Normale" },
    ],
  },
  sources: [
    { url: "https://a.fr/rss", nom: "Revue Alpha" },
    { url: "https://b.fr/rss", nom: "Revue Bravo", actif: false },
    { url: "https://c.fr/rss", nom: "Revue Charlie" },
    { url: "https://d.fr/rss", nom: "Revue Delta" },
  ],
  themes: [],
  consignes: {},
};

test("{organismes} : importance haute d'abord ; {sources} : sources actives seulement", () => {
  assert.equal(resoudreTexte("Autorités : {organismes}.", cfg), "Autorités : Journal officiel, HAS, CNIL, ARPP.");
  assert.equal(resoudreTexte("Presse : {sources}.", cfg), "Presse : Revue Alpha, Revue Charlie, Revue Delta.");
  assert.equal(resoudreTexte("{inconnu} {periode}", cfg), "{inconnu} {periode}");
});

test("liste vide : le renvoi le dit au lieu de rester en accolades", () => {
  assert.equal(resoudreTexte("{organismes}", { entreprise: {}, themes: [] }), "(non renseigné dans le dossier d'entreprise)");
});

test("une consigne qui recopie les organismes ou les sources est signalée", () => {
  const c = { ...cfg, consignes: { a: "Lire Journal officiel, HAS, CNIL et ARPP.", b: "Privilégier Revue Alpha, Revue Charlie, Revue Delta.", c: "Lire {organismes} et {sources}." } };
  const l = controles(c).map((x) => x.libelle + " " + x.detail);
  assert.ok(l.some((x) => x.includes("« a »") && x.includes("{organismes}")));
  assert.ok(l.some((x) => x.includes("« b »") && x.includes("{sources}") && x.includes("la page Sources")));
  assert.ok(!l.some((x) => x.includes("« c »")));
  assert.ok(!l.some((x) => x.includes("Renvoi inconnu")));
});

test("listes() expose organismes et sources", () => {
  const l = listes(cfg);
  assert.equal(l.organismes.length, 4);
  assert.equal(l.sources.length, 3);
});
