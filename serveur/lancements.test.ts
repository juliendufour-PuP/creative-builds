import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai } from "./_essais.ts";

let essai: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => { essai = await demarrerEssai(); });
after(async () => { await essai.arreter(); });

const complet = {
  client: "  Maison Dupont ",
  levier: "sma",
  produit: "Sérum éclat 30 ml",
  objectif: "Ventes en ligne",
  recommandation: "Visuels trop sombres, pas de bénéfice visible.",
  contraintes: { cible: "Femmes 30-50 ans", ton: "Chaleureux", date_livraison: "2027-01-15", inconnue: "ignorée" },
};

test("les migrations créent le schéma et s'inscrivent", async () => {
  const r = await essai.base.query("SELECT version FROM creative.schema_migrations ORDER BY version");
  assert.deepEqual(r.rows.map((l) => l.version), ["001_init", "002_role", "003_lancements", "004_budget_pieces_marque", "005_concepts_hooks", "006_referentiel", "007_motions", "008_notes", "009_motions_depot", "010_videos"]);
});

test("réglages : le SMA et ses trois placements", async () => {
  const r = await essai.appeler("GET", "/api/reglages");
  assert.equal(r.code, 200);
  assert.deepEqual(r.corps.leviers.map((l: any) => l.id), ["sma"]);
  assert.deepEqual(r.corps.leviers[0].placements.map((p: any) => p.id), ["fil", "story", "reel"]);
  assert.ok(r.corps.contraintes.some((c: any) => c.cle === "interdits"));
});

test("créer un lancement : brouillon, auteur, répartition par défaut", async () => {
  const r = await essai.appeler("POST", "/api/lancements", complet);
  assert.equal(r.code, 201);
  const l = r.corps.lancement;
  assert.equal(l.client, "Maison Dupont");
  assert.equal(l.etat, "brouillon");
  assert.equal(l.auteur, "poste-local");
  assert.equal(l.agence, "PumpUp");
  assert.deepEqual(l.contraintes, { cible: "Femmes 30-50 ans", ton: "Chaleureux", date_livraison: "2027-01-15" });
  assert.equal(l.nb_videos, 13);
  assert.equal(l.grille.videos, 13);
  assert.equal(l.grille.cases.length, 27);
});

test("champs obligatoires signalés un par un", async () => {
  const r = await essai.appeler("POST", "/api/lancements", { client: " ", levier: "tv" });
  assert.equal(r.code, 400);
  assert.deepEqual(Object.keys(r.corps.champs).sort(), ["client", "levier", "objectif", "produit"]);
});

test("date de livraison invalide et nombre de vidéos hors limites refusés", async () => {
  const r = await essai.appeler("POST", "/api/lancements", { ...complet, nb_videos: 28, contraintes: { date_livraison: "demain" } });
  assert.equal(r.code, 400);
  assert.ok(r.corps.champs.nb_videos);
  assert.ok(r.corps.champs["contraintes.date_livraison"]);
});

test("liste : le lancement créé y figure", async () => {
  const r = await essai.appeler("GET", "/api/lancements");
  assert.equal(r.code, 200);
  const l = r.corps.lancements.find((x: any) => x.client === "Maison Dupont");
  assert.ok(l);
  assert.equal(l.etat, "brouillon");
  assert.equal(l.levier, "sma");
});

test("rouvrir et modifier un brouillon", async () => {
  const cree = (await essai.appeler("POST", "/api/lancements", complet)).corps.lancement;
  const modifie = await essai.appeler("PATCH", `/api/lancements/${cree.id}`, { produit: "Sérum éclat 50 ml" });
  assert.equal(modifie.code, 200);
  assert.equal(modifie.corps.lancement.produit, "Sérum éclat 50 ml");
  assert.equal(modifie.corps.lancement.client, "Maison Dupont");
  const relu = await essai.appeler("GET", `/api/lancements/${cree.id}`);
  assert.equal(relu.corps.lancement.produit, "Sérum éclat 50 ml");
});

test("répartition : curseur, correction à la main, puis remise à zéro par le curseur", async () => {
  const cree = (await essai.appeler("POST", "/api/lancements", { ...complet, nb_videos: 9 })).corps.lancement;
  assert.equal(cree.grille.videos, 9);
  const corrige = await essai.appeler("PATCH", `/api/lancements/${cree.id}`, { corrections: { "1.1.fil": "video" } });
  assert.equal(corrige.corps.lancement.grille.videos, 10);
  const relu = await essai.appeler("GET", `/api/lancements/${cree.id}`);
  assert.deepEqual(relu.corps.lancement.corrections, { "1.1.fil": "video" });
  const curseur = await essai.appeler("PATCH", `/api/lancements/${cree.id}`, { nb_videos: 20 });
  assert.equal(curseur.corps.lancement.grille.videos, 20);
  assert.deepEqual(curseur.corps.lancement.corrections, {});
});

test("correction illisible refusée", async () => {
  const r = await essai.appeler("POST", "/api/lancements", { ...complet, corrections: { "4.1.fil": "video" } });
  assert.equal(r.code, 400);
  assert.ok(r.corps.champs.corrections);
});

test("un lancement qui n'est plus un brouillon ne se modifie plus", async () => {
  const cree = (await essai.appeler("POST", "/api/lancements", complet)).corps.lancement;
  await essai.base.query("UPDATE creative.lancements SET etat = 'concepts_proposes' WHERE id = $1", [cree.id]);
  const r = await essai.appeler("PATCH", `/api/lancements/${cree.id}`, { produit: "Autre" });
  assert.equal(r.code, 409);
});

test("lancement inconnu ou identifiant illisible : 404", async () => {
  assert.equal((await essai.appeler("GET", "/api/lancements/pas-un-uuid")).code, 404);
  assert.equal((await essai.appeler("GET", "/api/lancements/00000000-0000-4000-8000-000000000000")).code, 404);
});

test("écriture refusée sans en-tête de l'interface ou depuis un autre site", async () => {
  assert.equal((await essai.appeler("POST", "/api/lancements", complet, { "x-cb": "" })).code, 403);
  assert.equal((await essai.appeler("POST", "/api/lancements", complet, { "sec-fetch-site": "cross-site" })).code, 403);
});

test("JSON exigé", async () => {
  const r = await fetch(`${essai.url}/api/lancements`, { method: "POST", headers: { "x-cb": "1", "content-type": "text/plain" }, body: "client=x" });
  assert.equal(r.status, 415);
});

test("texte envoyé en Windows-1252 (PowerShell 5.1) : les accents sont gardés", async () => {
  const corps = Buffer.from(JSON.stringify({ ...complet, client: "Atelier Brisé", produit: "Bougie parfumée coulée à la main" }), "latin1");
  const r = await fetch(`${essai.url}/api/lancements`, { method: "POST", headers: { "x-cb": "1", "content-type": "application/json" }, body: corps });
  assert.equal(r.status, 201);
  const { lancement } = await r.json();
  assert.equal(lancement.client, "Atelier Brisé");
  assert.equal(lancement.produit, "Bougie parfumée coulée à la main");
});

test("grille à la demande", async () => {
  const r = await essai.appeler("GET", "/api/grille?levier=sma&videos=0");
  assert.equal(r.corps.videos, 0);
  assert.equal((await essai.appeler("GET", "/api/grille?levier=sma&videos=99")).code, 400);
  assert.equal((await essai.appeler("GET", "/api/grille?levier=tv")).code, 400);
});
