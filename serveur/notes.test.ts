import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai } from "./_essais.ts";

let essai: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => { essai = await demarrerEssai(); });
after(async () => { await essai.arreter(); });

async function nouveauLancement() {
  const r = await essai.appeler("POST", "/api/lancements", { client: "Atelier Brise", levier: "sma", produit: "Bougie Sous les pins", objectif: "Ventes en ligne" });
  assert.equal(r.code, 201, JSON.stringify(r.corps));
  return r.corps.lancement.id as string;
}

test("notes : ajout, modification, déplacement, suppression", async () => {
  const id = await nouveauLancement();
  const vide = await essai.appeler("GET", `/api/lancements/${id}/notes`);
  assert.deepEqual(vide.corps.notes, []);

  const cree = await essai.appeler("POST", `/api/lancements/${id}/notes`, { texte: "Tester le hook 3 en UGC", x: 120.4, y: -40 });
  assert.equal(cree.code, 201, JSON.stringify(cree.corps));
  const note = cree.corps.note;
  assert.equal(note.texte, "Tester le hook 3 en UGC");
  assert.equal(note.x, 120);
  assert.equal(note.couleur, "citron");
  assert.equal(note.auteur, "poste-local");

  const deplacee = await essai.appeler("PATCH", `/api/lancements/${id}/notes/${note.id}`, { x: 600, y: 300, couleur: "rose" });
  assert.equal(deplacee.code, 200);
  assert.equal(deplacee.corps.note.texte, "Tester le hook 3 en UGC");
  assert.equal(deplacee.corps.note.couleur, "rose");
  const reecrite = await essai.appeler("PATCH", `/api/lancements/${id}/notes/${note.id}`, { texte: "Hook 3 : parole dès 0 s" });
  assert.equal(reecrite.corps.note.texte, "Hook 3 : parole dès 0 s");
  assert.equal(reecrite.corps.note.x, 600);

  const liste = await essai.appeler("GET", `/api/lancements/${id}/notes`);
  assert.equal(liste.corps.notes.length, 1);

  assert.equal((await essai.appeler("DELETE", `/api/lancements/${id}/notes/${note.id}`)).code, 200);
  assert.equal((await essai.appeler("DELETE", `/api/lancements/${id}/notes/${note.id}`)).code, 404);
  assert.deepEqual((await essai.appeler("GET", `/api/lancements/${id}/notes`)).corps.notes, []);
});

test("notes : champs refusés, note d'un autre lancement, écriture sans en-tête", async () => {
  const id = await nouveauLancement();
  const autre = await nouveauLancement();
  const r = await essai.appeler("POST", `/api/lancements/${id}/notes`, { texte: "x".repeat(1001), x: "a", couleur: "violet" });
  assert.equal(r.code, 400);
  assert.ok(r.corps.champs.texte && r.corps.champs.x && r.corps.champs.y && r.corps.champs.couleur);
  assert.equal((await essai.appeler("PATCH", `/api/lancements/${id}/notes/pas-un-id`, { texte: "a" })).code, 404);

  const n = (await essai.appeler("POST", `/api/lancements/${id}/notes`, { x: 0, y: 0 })).corps.note;
  assert.equal(n.texte, "");
  assert.equal((await essai.appeler("PATCH", `/api/lancements/${autre}/notes/${n.id}`, { texte: "volée" })).code, 404);
  assert.equal((await essai.appeler("PATCH", `/api/lancements/${id}/notes/${n.id}`, {})).code, 400);
  assert.equal((await essai.appeler("PATCH", `/api/lancements/${id}/notes/${n.id}`, { x: 99999 })).code, 400);

  const sansEntete = await fetch(`${essai.url}/api/lancements/${id}/notes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ x: 1, y: 1 }) });
  assert.equal(sansEntete.status, 403);
  assert.equal((await essai.appeler("GET", "/api/lancements/00000000-0000-0000-0000-000000000000/notes")).code, 404);
});

test("notes : suivent l'export et sont recréées à l'import", async () => {
  const id = await nouveauLancement();
  await essai.appeler("POST", `/api/lancements/${id}/notes`, { texte: "À montrer à Mélissa", x: 10, y: 20, couleur: "ciel" });
  const e = await essai.appeler("GET", `/api/lancements/${id}/export`);
  assert.equal(e.code, 200);
  assert.deepEqual(e.corps.notes, [{ texte: "À montrer à Mélissa", x: 10, y: 20, couleur: "ciel", auteur: "poste-local" }]);
  e.corps.notes.push({ texte: "illisible", x: "loin" });
  const imp = await essai.appeler("POST", "/api/lancements/import", e.corps);
  assert.equal(imp.code, 201, JSON.stringify(imp.corps));
  const recrees = (await essai.appeler("GET", `/api/lancements/${imp.corps.lancement.id}/notes`)).corps.notes;
  assert.equal(recrees.length, 1);
  assert.equal(recrees[0].texte, "À montrer à Mélissa");
  assert.equal(recrees[0].couleur, "ciel");
});
