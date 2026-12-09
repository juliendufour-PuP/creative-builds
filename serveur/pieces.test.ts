import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { demarrerEssai, LANCEMENT, PNG } from "./_essais.ts";

let essai: Awaited<ReturnType<typeof demarrerEssai>>;
let google: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => { essai = await demarrerEssai(); google = await demarrerEssai("google"); });
after(async () => { await essai.arreter(); await google.arreter(); });

const nouveau = async () => (await essai.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;

test("un lancement neuf manque de son site et de son logo", async () => {
  const l = await nouveau();
  assert.deepEqual(l.manque, ["Site", "Logo"]);
});

test("site : adresse complétée, une seule à la fois", async () => {
  const l = await nouveau();
  const a = await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "www.exemple.fr" });
  assert.equal(a.code, 201);
  assert.equal(a.corps.piece.url, "https://www.exemple.fr/");
  assert.deepEqual(a.corps.manque, ["Logo"]);
  await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "https://autre.exemple.fr/accueil" });
  const liste = (await essai.appeler("GET", `/api/lancements/${l.id}/pieces`)).corps.pieces;
  assert.deepEqual(liste.map((p: any) => p.url), ["https://autre.exemple.fr/accueil"]);
});

test("adresse illisible ou d'un autre protocole refusée", async () => {
  const l = await nouveau();
  for (const url of ["", "javascript:alert(1)", "ftp://exemple.fr", "https://utilisateur:secret@exemple.fr", "localhost"]) {
    const r = await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "reseau_social", url });
    assert.equal(r.code, 400, url);
    assert.ok(r.corps.champs.url, url);
  }
});

test("logo : dépôt, lecture du fichier, remplacement, suppression", async () => {
  const l = await nouveau();
  const depot = await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=${encodeURIComponent("Logo Dupont.png")}`, PNG, "image/png");
  assert.equal(depot.code, 201);
  assert.equal(depot.corps.piece.mime, "image/png");
  assert.equal(depot.corps.piece.nom, "Logo Dupont.png");
  assert.equal(depot.corps.piece.taille, PNG.length);

  const fichier = await fetch(`${essai.url}/fichiers/${depot.corps.piece.id}`);
  assert.equal(fichier.status, 200);
  assert.equal(fichier.headers.get("content-type"), "image/png");
  assert.match(fichier.headers.get("content-security-policy") ?? "", /sandbox/);
  assert.deepEqual(Buffer.from(await fichier.arrayBuffer()), PNG);

  const second = await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=nouveau.png`, PNG, "image/png");
  const liste = (await essai.appeler("GET", `/api/lancements/${l.id}/pieces`)).corps.pieces;
  assert.deepEqual(liste.map((p: any) => p.id), [second.corps.piece.id]);
  assert.equal((await fetch(`${essai.url}/fichiers/${depot.corps.piece.id}`)).status, 404);
  assert.equal((await readdir(path.join(essai.dossierFichiers, l.id))).length, 1);

  assert.equal((await essai.appeler("DELETE", `/api/pieces/${second.corps.piece.id}`)).code, 200);
  assert.equal((await readdir(path.join(essai.dossierFichiers, l.id))).length, 0);
  assert.equal((await essai.appeler("DELETE", `/api/pieces/${second.corps.piece.id}`)).code, 404);
});

test("plusieurs contenus et captures, en fichier ou en lien", async () => {
  const l = await nouveau();
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=capture&nom=a.png`, PNG);
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=capture&nom=b.png`, PNG);
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=contenu&nom=visuel.png`, PNG);
  await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "contenu", url: "https://exemple.fr/catalogue" });
  await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "reseau_social", url: "https://www.instagram.com/exemple" });
  const liste = (await essai.appeler("GET", `/api/lancements/${l.id}/pieces`)).corps.pieces;
  assert.deepEqual(liste.map((p: any) => p.type).sort(), ["capture", "capture", "contenu", "contenu", "reseau_social"]);
});

test("format refusé : reconnu à son contenu, pas à ce qui est annoncé", async () => {
  const l = await nouveau();
  const faux = await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=logo.png`, Buffer.from("MZ ceci n'est pas une image"), "image/png");
  assert.equal(faux.code, 415);
  assert.match(faux.corps.erreur, /Format non accepté/);
  const html = await essai.deposer(`/api/lancements/${l.id}/pieces?type=contenu&nom=page.svg`, Buffer.from("<html><script>alert(1)</script></html>"), "image/svg+xml");
  assert.equal(html.code, 415);
  const vide = await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=vide.png`, Buffer.alloc(0), "image/png");
  assert.equal(vide.code, 400);
});

test("fichier trop lourd refusé", async () => {
  const l = await nouveau();
  const lourd = Buffer.concat([PNG, Buffer.alloc(20 * 1024 * 1024)]);
  const r = await essai.deposer(`/api/lancements/${l.id}/pieces?type=contenu&nom=lourd.png`, lourd, "image/png");
  assert.equal(r.code, 413);
});

test("un lien ne se dépose pas en fichier, et inversement ; type inconnu refusé", async () => {
  const l = await nouveau();
  assert.equal((await essai.deposer(`/api/lancements/${l.id}/pieces?type=site&nom=a.png`, PNG)).code, 400);
  assert.equal((await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "logo", url: "https://exemple.fr/logo.png" })).code, 400);
  assert.equal((await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "autre", url: "https://exemple.fr" })).code, 400);
});

test("pièces figées quand le lancement n'est plus un brouillon", async () => {
  const l = await nouveau();
  const logo = await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=a.png`, PNG);
  await essai.base.query("UPDATE creative.lancements SET etat = 'concepts_proposes' WHERE id = $1", [l.id]);
  assert.equal((await essai.deposer(`/api/lancements/${l.id}/pieces?type=capture&nom=b.png`, PNG)).code, 409);
  assert.equal((await essai.appeler("DELETE", `/api/pieces/${logo.corps.piece.id}`)).code, 409);
  assert.equal((await fetch(`${essai.url}/fichiers/${logo.corps.piece.id}`)).status, 200);
});

test("aucun fichier servi sans connexion Google", async () => {
  const cree = await fetch(`${google.url}/api/lancements`, { method: "POST", headers: { "content-type": "application/json", "x-cb": "1", "x-forwarded-email": "a.b@pumpup.fr" }, body: JSON.stringify(LANCEMENT) });
  const id = (await cree.json()).lancement.id;
  const depot = await fetch(`${google.url}/api/lancements/${id}/pieces?type=logo&nom=a.png`, { method: "POST", headers: { "x-cb": "1", "x-forwarded-email": "a.b@pumpup.fr" }, body: PNG });
  const piece = (await depot.json()).piece;
  assert.equal(piece.ajoutee_par, "a.b@pumpup.fr");
  assert.equal((await fetch(`${google.url}/fichiers/${piece.id}`)).status, 401);
  assert.equal((await fetch(`${google.url}/fichiers/${piece.id}`, { headers: { "x-forwarded-email": "a.b@pumpup.fr" } })).status, 200);
});
