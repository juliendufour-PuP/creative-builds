import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { demarrerEssai } from "./_essais.ts";

let essai: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => {
  essai = await demarrerEssai("local");
});
after(() => essai.arreter());

const DEPART = JSON.parse(readFileSync(path.join(import.meta.dirname, "referentiel-depart.json"), "utf8"));
const copie = (modifs: Record<string, unknown> = {}) => ({ ...structuredClone(DEPART), ...modifs });

test("sans import : le référentiel de départ, complet", async () => {
  const r = await essai.appeler("GET", "/api/referentiel");
  assert.equal(r.code, 200);
  assert.equal(r.corps.etat.source, "depart");
  assert.match(r.corps.etat.adresse_artefact, /^https:\/\/claude\.ai\/artifact\//);
  assert.equal(r.corps.referentiel.typologies_concept.length, 8);
  assert.equal(r.corps.referentiel.typologies_hook.length, 35);
  assert.deepEqual(r.corps.incompletes, []);
});

test("refus : fichier étranger, rang en double, case orpheline, nom vide ; rien n'est remplacé", async () => {
  const doubleRang = copie();
  doubleRang.matrice.push({ concept: "c-trend", hook: "h-01", rang: 1 });
  const orpheline = copie();
  orpheline.matrice.push({ concept: "c-trend", hook: "h-99", rang: null });
  const nomVide = copie();
  nomVide.typologies_concept[0].nom = "  ";
  const idDouble = copie();
  idDouble.typologies_hook[1].id = "h-01";
  for (const corps of [{ format: "autre" }, copie({ version: 2 }), doubleRang, orpheline, nomVide, idDouble, copie({ typologies_concept: [] })]) {
    const r = await essai.appeler("POST", "/api/referentiel", corps);
    assert.equal(r.code, 400, JSON.stringify(r.corps));
  }
  assert.equal((await essai.appeler("GET", "/api/referentiel")).corps.etat.source, "depart");
});

test("import : remplace le référentiel, garde qui l'a importé", async () => {
  const fichier = copie({ modifie_le: "2026-12-19T09:00:00.000Z" });
  fichier.typologies_concept[0].nom = "Problème puis solution";
  const r = await essai.appeler("POST", "/api/referentiel", fichier);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.etat.source, "import");
  assert.equal(r.corps.etat.importe_par, "poste-local");
  assert.equal(r.corps.etat.modifie_le, "2026-12-19T09:00:00.000Z");
  const lu = (await essai.appeler("GET", "/api/referentiel")).corps;
  assert.equal(lu.referentiel.typologies_concept[0].nom, "Problème puis solution");
});

test("un fichier plus ancien que le référentiel importé est refusé", async () => {
  const r = await essai.appeler("POST", "/api/referentiel", copie({ modifie_le: "2026-12-18T08:00:00.000Z" }));
  assert.equal(r.code, 409);
  assert.match(r.corps.erreur, /plus ancien/);
});

test("une ligne sans ses trois hooks s'importe et se signale", async () => {
  const fichier = copie({ modifie_le: "2026-12-20T09:00:00.000Z" });
  fichier.typologies_concept.push({ id: "c-nouveau", nom: "Typologie en cours", description: "" });
  fichier.matrice.push({ concept: "c-nouveau", hook: "h-01", rang: 1 });
  const r = await essai.appeler("POST", "/api/referentiel", fichier);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  assert.deepEqual(r.corps.incompletes, ["Typologie en cours"]);
});

test("import sans l'en-tête de l'interface refusé", async () => {
  const r = await fetch(`${essai.url}/api/referentiel`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(DEPART) });
  assert.equal(r.status, 403);
});
