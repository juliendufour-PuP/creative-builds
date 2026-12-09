import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AddressInfo } from "node:net";
import { creerApplication, type Acces } from "./application.ts";

const DOSSIER_WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "web");

const baseDisponible = { query: async () => ({ rows: [{}], rowCount: 1 }) };
const baseEnPanne = { query: async () => { throw new Error("base injoignable"); } };

const serveurs: http.Server[] = [];

async function demarrer(acces: Acces, base: any = baseDisponible, domaineAdresses?: string) {
  const serveur = http.createServer(creerApplication({ base, acces, dossierWeb: DOSSIER_WEB, dossierFichiers: "/dev/null/aucun", utilisateurLocal: "poste-local", domaineAdresses }));
  serveurs.push(serveur);
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  return `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`;
}

let local = "";
let google = "";
let localSansBase = "";

before(async () => {
  local = await demarrer("local");
  google = await demarrer("google");
  localSansBase = await demarrer("local", baseEnPanne);
});

after(() => {
  for (const s of serveurs) s.close();
});

const connecte = { "x-forwarded-email": "Prenom.Nom@pumpup.fr" };

test("accueil servi en local", async () => {
  const r = await fetch(`${local}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.match(await r.text(), /Creative Builds/);
});

test("accueil servi avec une connexion Google", async () => {
  const r = await fetch(`${google}/`, { headers: connecte });
  assert.equal(r.status, 200);
});

test("sans connexion Google, ni page ni API ne répondent", async () => {
  for (const chemin of ["/", "/app.js", "/api/moi", "/api/sante", "/api/inconnue"]) {
    const r = await fetch(`${google}${chemin}`);
    assert.equal(r.status, 401, chemin);
  }
});

test("adresse mal formée refusée", async () => {
  const r = await fetch(`${google}/api/moi`, { headers: { "x-forwarded-email": "pas une adresse" } });
  assert.equal(r.status, 401);
});

test("identité renvoyée, adresse en minuscules", async () => {
  const r = await fetch(`${google}/api/moi`, { headers: connecte });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { email: "prenom.nom@pumpup.fr", acces: "google" });
});

test("en local, l'en-tête d'identité n'est pas cru", async () => {
  const r = await fetch(`${local}/api/moi`, { headers: connecte });
  assert.deepEqual(await r.json(), { email: "poste-local", acces: "local" });
});

test("santé : base joignable", async () => {
  const r = await fetch(`${local}/api/sante`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, base: true });
});

test("santé : base injoignable", async () => {
  const r = await fetch(`${localSansBase}/api/sante`);
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { ok: false, base: false });
});

test("route d'API inconnue", async () => {
  const r = await fetch(`${local}/api/inconnue`);
  assert.equal(r.status, 404);
});

test("fichier hors du dossier web refusé", async () => {
  for (const chemin of ["/..%2Fpackage.json", "/%2e%2e/package.json", "/serveur/principal.ts"]) {
    const r = await fetch(`${local}${chemin}`);
    assert.equal(r.status, 404, chemin);
  }
});

test("écriture refusée sur une page", async () => {
  const r = await fetch(`${local}/`, { method: "POST" });
  assert.equal(r.status, 405);
});

test("en-têtes de sécurité présents", async () => {
  const r = await fetch(`${local}/`);
  assert.match(r.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
});

test("domaine des adresses : seules celles du domaine entrent", async () => {
  const url = await demarrer("google", baseDisponible, "pumpup.fr");
  const code = async (email: string) => (await fetch(`${url}/api/moi`, { headers: { "x-forwarded-email": email } })).status;
  assert.equal(await code("Prenom.Nom@PumpUp.fr"), 200);
  assert.equal(await code("prenom.nom@gmail.com"), 401);
  assert.equal(await code("prenom.nom@pumpup.fr.exemple.com"), 401);
  assert.equal(await code("prenom.nom@faux-pumpup.fr"), 401);
});
