import { test } from "node:test";
import assert from "node:assert/strict";
import { calculerGrille, cleCase, repartir } from "./grille.ts";
import { LEVIERS } from "./leviers.ts";

const sma = LEVIERS.sma;
const compter = (cases: { placement: string; type: string }[], placement: string, type: string) => cases.filter((c) => c.placement === placement && c.type === type).length;

test("27 emplacements, dans l'ordre concept, hook, placement", () => {
  const cases = repartir(sma, 13);
  assert.equal(cases.length, 27);
  assert.deepEqual(cases.slice(0, 4).map(cleCase), ["1.1.fil", "1.1.story", "1.1.reel", "1.2.fil"]);
  assert.equal(new Set(cases.map(cleCase)).size, 27);
});

test("répartition par défaut : 9 Reels vidéo, 4 stories vidéo, le reste statique", () => {
  const g = calculerGrille(sma, 13);
  assert.equal(g.videos, 13);
  assert.equal(g.statiques, 14);
  assert.equal(compter(g.cases, "reel", "video"), 9);
  assert.equal(compter(g.cases, "story", "video"), 4);
  assert.equal(compter(g.cases, "story", "statique"), 5);
  assert.equal(compter(g.cases, "fil", "statique"), 9);
});

test("toute proportion de 0 à 27 donne le bon total, Reels puis stories puis fil", () => {
  for (let n = 0; n <= 27; n++) {
    const g = calculerGrille(sma, n);
    assert.equal(g.videos, n, `vidéos pour ${n}`);
    assert.equal(g.statiques, 27 - n);
    assert.equal(compter(g.cases, "reel", "video"), Math.min(n, 9));
    assert.equal(compter(g.cases, "story", "video"), Math.min(Math.max(n - 9, 0), 9));
    assert.equal(compter(g.cases, "fil", "video"), Math.max(n - 18, 0));
  }
});

test("nombre de vidéos hors limites refusé", () => {
  for (const n of [-1, 28, 1.5, Number.NaN]) assert.throws(() => repartir(sma, n), RangeError);
});

test("les corrections à la main changent les totaux", () => {
  const g = calculerGrille(sma, 13, { "1.1.fil": "video", "1.1.reel": "statique", "2.2.fil": "video" });
  assert.equal(g.videos, 14);
  assert.equal(g.statiques, 13);
  assert.equal(g.cases.find((c) => cleCase(c) === "1.1.fil")?.type, "video");
  assert.equal(g.cases.find((c) => cleCase(c) === "1.1.reel")?.type, "statique");
});
