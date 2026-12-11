import test from "node:test";
import assert from "node:assert/strict";
import { FORMATS } from "../lib/dates.ts";

// Les options telles qu'elles étaient écrites dans chaque page : le texte affiché ne doit pas changer.
const AVANT = {
  jourCourt: { timeZone: "Europe/Paris", day: "numeric", month: "short" },
  jourCourtAnnee: { timeZone: "Europe/Paris", day: "numeric", month: "short", year: "numeric" },
  jourLong: { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long" },
  dateHeure: { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" },
  dateHeureCourte: { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" },
};

test("chaque format commun affiche la même chose qu'avant, à l'heure de Paris", () => {
  const dates = [new Date("2026-12-08T06:55:21Z"), new Date("2026-03-29T00:30:00Z"), new Date("2026-12-31T23:30:00Z")];
  for (const [nom, avant] of Object.entries(AVANT)) {
    assert.deepEqual({ ...FORMATS[nom] }, avant, nom);
    for (const d of dates) assert.equal(d.toLocaleString("fr-FR", FORMATS[nom]), d.toLocaleString("fr-FR", avant), nom);
  }
  assert.equal(new Date("2026-12-31T23:30:00Z").toLocaleDateString("fr-FR", FORMATS.jourCourt), "1 janv.");
});
