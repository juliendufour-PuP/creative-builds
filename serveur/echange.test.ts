import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai, fauxMoteur, LANCEMENT, PNG } from "./_essais.ts";

// Deux postes : celui qui exporte, celui du collègue qui importe.
let poste: Awaited<ReturnType<typeof demarrerEssai>>;
let collegue: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => {
  poste = await demarrerEssai("local", undefined, fauxMoteur().moteur);
  collegue = await demarrerEssai("local");
});
after(async () => {
  await poste.arreter();
  await collegue.arreter();
});

const DETAILS = {
  ...LANCEMENT,
  recommandation: "Montrer le geste.",
  contraintes: { cible: "Femmes de 35 à 55 ans", interdits: "miracle" },
  nb_videos: 10,
  plafond: 60,
  marque: { resume: "Maison Dupont, cosmétiques.", palette: ["#203b32"] },
};

async function lancementComplet() {
  const l = (await poste.appeler("POST", "/api/lancements", DETAILS)).corps.lancement;
  await poste.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "https://www.exemple.fr" });
  await poste.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=${encodeURIComponent("Logo Dupont.png")}`, PNG, "image/png");
  await poste.appeler("POST", `/api/lancements/${l.id}/concepts`);
  await poste.appeler("PATCH", `/api/lancements/${l.id}/concepts/2/hooks/1`, { texte: "Corrigé à la main" });
  return l.id as string;
}

async function exporter(id: string) {
  const r = await fetch(`${poste.url}/api/lancements/${id}/export`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-disposition") ?? "", /attachment/);
  return r.json();
}

test("export : réglages, pièces avec leurs fichiers, concepts et hooks", async () => {
  const id = await lancementComplet();
  const e = await exporter(id);
  assert.equal(e.format, "creative-builds-lancement");
  assert.equal(e.lancement.client, "Maison Dupont");
  assert.equal(e.lancement.etat, "concepts_proposes");
  assert.equal(e.lancement.nb_videos, 10);
  assert.deepEqual(e.pieces.map((p: any) => p.type).sort(), ["logo", "site"]);
  assert.equal(Buffer.from(e.pieces.find((p: any) => p.type === "logo").contenu, "base64").compare(PNG), 0);
  assert.equal(e.concepts.length, 3);
  assert.equal(e.concepts[1].hooks[0].texte, "Corrigé à la main");
  assert.equal(e.concepts[1].hooks[0].origine, "main");
});

test("import chez un collègue : nouveau lancement identique, fichiers compris", async () => {
  const id = await lancementComplet();
  await poste.appeler("POST", `/api/lancements/${id}/validation`);
  const e = await exporter(id);
  const r = await collegue.appeler("POST", "/api/lancements/import", e);
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  const l = r.corps.lancement;
  assert.notEqual(l.id, id);
  assert.equal(l.etat, "concepts_valides");
  assert.equal(l.auteur, "poste-local");
  assert.equal(l.plafond, 60);
  assert.equal(l.marque.resume, "Maison Dupont, cosmétiques.");
  assert.deepEqual(l.manque, []);
  const c = (await collegue.appeler("GET", `/api/lancements/${l.id}/concepts`)).corps;
  assert.equal(c.concepts.length, 3);
  assert.equal(c.concepts[1].hooks[0].texte, "Corrigé à la main");
  const logo = (await collegue.appeler("GET", `/api/lancements/${l.id}/pieces`)).corps.pieces.find((p: any) => p.type === "logo");
  assert.equal(logo.nom, "Logo Dupont.png");
  const fichier = Buffer.from(await (await fetch(`${collegue.url}/fichiers/${logo.id}`)).arrayBuffer());
  assert.equal(fichier.compare(PNG), 0);
});

test("un brouillon s'importe en brouillon, modifiable", async () => {
  const l = (await poste.appeler("POST", "/api/lancements", DETAILS)).corps.lancement;
  const e = await exporter(l.id);
  const r = await collegue.appeler("POST", "/api/lancements/import", e);
  assert.equal(r.code, 201);
  assert.equal(r.corps.lancement.etat, "brouillon");
  assert.equal((await collegue.appeler("PATCH", `/api/lancements/${r.corps.lancement.id}`, { produit: "Autre" })).code, 200);
});

test("fichier étranger ou abîmé : refusé, aucun lancement créé", async () => {
  const id = await lancementComplet();
  const e = await exporter(id);
  const avant = (await collegue.appeler("GET", "/api/lancements")).corps.lancements.length;
  const abimes = [
    { autre: "chose" },
    { ...e, version: 2 },
    { ...e, concepts: e.concepts.slice(0, 2) },
    { ...e, pieces: [{ type: "logo", nom: "x.exe", contenu: Buffer.from("MZ pas une image").toString("base64") }] },
    { ...e, pieces: [{ type: "site", url: "javascript:alert(1)" }] },
    { ...e, lancement: { ...e.lancement, client: "" } },
  ];
  for (const corps of abimes) {
    const r = await collegue.appeler("POST", "/api/lancements/import", corps);
    assert.equal(r.code, 400, JSON.stringify(corps).slice(0, 80));
  }
  assert.equal((await collegue.appeler("GET", "/api/lancements")).corps.lancements.length, avant);
});

test("import sans l'en-tête de l'interface refusé", async () => {
  const r = await fetch(`${collegue.url}/api/lancements/import`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  assert.equal(r.status, 403);
});
