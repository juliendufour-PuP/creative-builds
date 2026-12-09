import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai, LANCEMENT } from "./_essais.ts";
import { estimer, etatBudget, reserver, solder, TARIFS } from "./budget.ts";

let essai: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => { essai = await demarrerEssai(); });
after(async () => { await essai.arreter(); });

const nouveau = async (plus: object = {}) => (await essai.appeler("POST", "/api/lancements", { ...LANCEMENT, ...plus })).corps.lancement;
const demande = (lancement: string, cle: string, cout: number) => ({ lancement, objet: "image de référence", fournisseur: "essai", modele: "faux", cout_estime: cout, cle });

test("estimation par étape, pour la répartition par défaut", () => {
  const e = estimer({ videos: 13, statiques: 14 });
  assert.equal(e.references, 1.62);
  assert.equal(e.statiques, 2.52);
  assert.equal(e.videos, 32.24);
  assert.equal(e.total, 36.38);
  assert.equal(estimer({ videos: 0, statiques: 27 }, { ...TARIFS, image: 0.1 }).total, 3.6);
});

test("plafond par défaut de 75 $, estimations jointes au lancement", async () => {
  const l = await nouveau();
  assert.equal(l.plafond, 75);
  assert.equal(l.attente_accord, false);
  assert.equal(l.estimations.total, 36.38);
  const b = await essai.appeler("GET", `/api/lancements/${l.id}/budget`);
  assert.equal(b.code, 200);
  assert.deepEqual({ plafond: b.corps.plafond, depense: b.corps.depense, reste: b.corps.reste }, { plafond: 75, depense: 0, reste: 75 });
  assert.equal(b.corps.estimations.videos, 32.24);
});

test("plafond modifiable sur le brouillon, borné", async () => {
  const l = await nouveau({ plafond: 50 });
  assert.equal(l.plafond, 50);
  const m = await essai.appeler("PATCH", `/api/lancements/${l.id}`, { plafond: 120 });
  assert.equal(m.corps.lancement.plafond, 120);
  const refuse = await essai.appeler("PATCH", `/api/lancements/${l.id}`, { plafond: 0 });
  assert.equal(refuse.code, 400);
  assert.ok(refuse.corps.champs.plafond);
});

test("cumul : en cours à l'estimation, faite au coût réel, échec non compté", async () => {
  const l = await nouveau({ plafond: 10 });
  await reserver(essai.base, demande(l.id, "c-1", 2));
  await reserver(essai.base, demande(l.id, "c-2", 2));
  await reserver(essai.base, demande(l.id, "c-3", 2));
  assert.equal((await etatBudget(essai.base, l.id)).depense, 6);
  await solder(essai.base, "c-1", { etat: "faite", cout_reel: 1.5 });
  await solder(essai.base, "c-2", { etat: "echec" });
  const etat = await etatBudget(essai.base, l.id);
  assert.equal(etat.depense, 3.5);
  assert.equal(etat.reste, 6.5);
});

test("la même clé ne compte qu'une fois", async () => {
  const l = await nouveau({ plafond: 10 });
  const a = await reserver(essai.base, demande(l.id, "meme-cle", 3));
  const b = await reserver(essai.base, demande(l.id, "meme-cle", 3));
  assert.equal(a.deja, false);
  assert.equal(b.deja, true);
  assert.equal(a.generation.id, b.generation.id);
  assert.equal((await etatBudget(essai.base, l.id)).depense, 3);
});

test("arrêt au plafond, attente d'accord, puis reprise après accord", async () => {
  const l = await nouveau({ plafond: 5 });
  await reserver(essai.base, demande(l.id, "p-1", 4));
  await assert.rejects(reserver(essai.base, demande(l.id, "p-2", 2)), (e: any) => e.code === 402);
  assert.equal((await etatBudget(essai.base, l.id)).attente_accord, true);
  assert.equal((await etatBudget(essai.base, l.id)).depense, 4);
  // Tant que l'accord n'est pas donné, même une petite génération est refusée.
  await assert.rejects(reserver(essai.base, demande(l.id, "p-3", 0.5)), (e: any) => e.code === 402);

  const tropBas = await essai.appeler("POST", `/api/lancements/${l.id}/accord`, { plafond: 4 });
  assert.equal(tropBas.code, 400);
  const accord = await essai.appeler("POST", `/api/lancements/${l.id}/accord`, { plafond: 20 });
  assert.equal(accord.code, 200);
  assert.equal(accord.corps.plafond, 20);
  assert.equal(accord.corps.attente_accord, false);

  const reprise = await reserver(essai.base, demande(l.id, "p-2", 2));
  assert.equal(reprise.deja, false);
  const b = await essai.appeler("GET", `/api/lancements/${l.id}/budget`);
  assert.equal(b.corps.depense, 6);
  assert.equal(b.corps.accords.length, 1);
  assert.deepEqual({ par: b.corps.accords[0].par, de: b.corps.accords[0].ancien_plafond, a: b.corps.accords[0].nouveau_plafond }, { par: "poste-local", de: 5, a: 20 });
});

test("budget d'un lancement inconnu : 404", async () => {
  assert.equal((await essai.appeler("GET", "/api/lancements/00000000-0000-4000-8000-000000000000/budget")).code, 404);
});
