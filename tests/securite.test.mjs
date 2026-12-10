import test from "node:test";
import assert from "node:assert/strict";
import { ipInterne, nomInterne, verifierAdresse } from "../lib/adresse-sure.ts";
import * as c from "../lib/comptes-regles.ts";

test("adresses IP internes refusées, publiques acceptées", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.17.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1"])
    assert.ok(ipInterne(ip), ip);
  for (const ip of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) assert.ok(!ipInterne(ip), ip);
});

test("noms internes refusés (dont conteneurs Docker)", () => {
  for (const h of ["localhost", "postgres", "echo-app", "caddy", "serveur.local", "db.internal", "x.localhost", "[::1]", "127.0.0.1", "LOCALHOST."])
    assert.ok(nomInterne(h), h);
  for (const h of ["www.lemonde.fr", "ideal-audition.fr", "8.8.8.8"]) assert.ok(!nomInterne(h), h);
});

test("vérification d'une adresse avant lecture", async () => {
  for (const u of ["http://169.254.169.254/latest/meta-data/", "http://postgres:5432/", "http://[::ffff:7f00:1]/", "file:///etc/passwd", "http://user:pw@exemple.fr/", "http://2130706433/"])
    assert.equal((await verifierAdresse(new URL(u))).ok, false, u);
  assert.equal((await verifierAdresse(new URL("https://8.8.8.8/"))).ok, true);
});

test("IP du visiteur : dernière valeur de x-forwarded-for", () => {
  assert.equal(c.ipDuClient("1.1.1.1, 9.9.9.9", null), "9.9.9.9");
  assert.equal(c.ipDuClient(null, "5.5.5.5"), "5.5.5.5");
  assert.equal(c.ipDuClient(null, null), "inconnue");
});

test("essais de connexion : clés et blocage", () => {
  assert.deepEqual(c.clesEssai("9.9.9.9", ""), ["ip:9.9.9.9"]);
  assert.deepEqual(c.clesEssai("9.9.9.9", " Yael "), ["ip:9.9.9.9", "id:yael"]);
  assert.equal(c.bloque([c.ESSAIS_MAX - 1, 0]), false);
  assert.equal(c.bloque([1, c.ESSAIS_MAX]), true);
});
