import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai, fauxMoteur, LANCEMENT, PNG } from "./_essais.ts";

const faux = fauxMoteur();
let essai: Awaited<ReturnType<typeof demarrerEssai>>;
let sansRedaction: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => {
  essai = await demarrerEssai("local", undefined, faux.moteur);
  sansRedaction = await demarrerEssai("local");
});
after(async () => {
  await essai.arreter();
  await sansRedaction.arreter();
});

const DETAILS = {
  ...LANCEMENT,
  recommandation: "Montrer le geste du matin, pas le flacon.",
  contraintes: { cible: "Femmes de 35 à 55 ans", ton: "Chaleureux", interdits: "miracle\nanti-âge, garanti", date_livraison: "2027-01-15" },
  marque: { resume: "Maison Dupont, cosmétiques fabriqués en Bretagne.", palette: [] },
};

// Lancement prêt à sortir du brouillon : site et logo fournis.
async function pret(e = essai) {
  const l = (await e.appeler("POST", "/api/lancements", DETAILS)).corps.lancement;
  await e.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "https://www.exemple.fr" });
  await e.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=logo.png`, PNG, "image/png");
  return l.id as string;
}

async function propose() {
  const id = await pret();
  const r = await essai.appeler("POST", `/api/lancements/${id}/concepts`);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  return { id, ...r.corps };
}

test("disponibilité de la rédaction annoncée", async () => {
  const r = await essai.appeler("GET", "/api/redaction");
  assert.equal(r.corps.ok, true);
  const sans = await sansRedaction.appeler("GET", "/api/redaction");
  assert.equal(sans.corps.ok, false);
  assert.match(sans.corps.message, /Claude Code/);
});

test("proposition : 3 concepts et 9 hooks, le lancement passe à « concepts proposés »", async () => {
  const { id, concepts, etat } = await propose();
  assert.equal(etat, "concepts_proposes");
  assert.equal(concepts.length, 3);
  assert.deepEqual(concepts.map((c: any) => c.motivation), ["Motivation 1", "Motivation 2", "Motivation 3"]);
  assert.deepEqual(concepts[1].hooks.map((h: any) => h.texte), ["Hook 2.1", "Hook 2.2", "Hook 2.3"]);
  assert.equal(concepts[0].origine, "faux");
  const l = (await essai.appeler("GET", `/api/lancements/${id}`)).corps.lancement;
  assert.equal(l.etat, "concepts_proposes");
  // Le brouillon ne se modifie plus.
  const modif = await essai.appeler("PATCH", `/api/lancements/${id}`, { produit: "Autre" });
  assert.equal(modif.code, 409);
});

test("la consigne tient compte de la recommandation, du résumé de marque et des contraintes", async () => {
  await propose();
  const d = faux.etat.demandes.at(-1)!;
  assert.equal(d.tache, "proposer");
  for (const attendu of ["Montrer le geste du matin", "cosmétiques fabriqués en Bretagne", "Femmes de 35 à 55 ans", "Chaleureux", "miracle", "anti-âge", "Sérum éclat 30 ml", "Ventes en ligne"]) {
    assert.ok(d.consigne.includes(attendu), attendu);
  }
  assert.ok(!d.consigne.includes("2027-01-15"), "la date de livraison ne sert pas à la rédaction");
  assert.match(d.systeme, /N'invente aucun fait/);
});

test("pas de proposition sans site ni logo", async () => {
  const l = (await essai.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;
  const r = await essai.appeler("POST", `/api/lancements/${l.id}/concepts`);
  assert.equal(r.code, 409);
  assert.match(r.corps.erreur, /site, logo/);
});

test("sans rédacteur ou rédacteur indisponible : refus clair, le lancement reste en brouillon", async () => {
  const id = await pret(sansRedaction);
  const r = await sansRedaction.appeler("POST", `/api/lancements/${id}/concepts`);
  assert.equal(r.code, 503);
  faux.etat.ok = false;
  try {
    const id2 = await pret();
    const r2 = await essai.appeler("POST", `/api/lancements/${id2}/concepts`);
    assert.equal(r2.code, 503);
    assert.equal((await essai.appeler("GET", `/api/lancements/${id2}`)).corps.lancement.etat, "brouillon");
  } finally {
    faux.etat.ok = true;
  }
});

test("échec de Claude : message lisible, rien n'est enregistré", async () => {
  faux.etat.echec = "La limite d'usage de votre abonnement Claude est atteinte.";
  try {
    const id = await pret();
    const r = await essai.appeler("POST", `/api/lancements/${id}/concepts`);
    assert.equal(r.code, 502);
    assert.match(r.corps.erreur, /limite d'usage/);
    const apres = (await essai.appeler("GET", `/api/lancements/${id}/concepts`)).corps;
    assert.equal(apres.etat, "brouillon");
    assert.equal(apres.concepts.length, 0);
  } finally {
    faux.etat.echec = null;
  }
});

test("un mot interdit dans un hook est signalé, sans accent ni casse", async () => {
  faux.etat.hooksInterdits = ["Un résultat MIRACLE dès demain", "Effet anti-age visible"];
  try {
    const { concepts, interdits } = await propose();
    assert.deepEqual(interdits, ["miracle", "anti-âge", "garanti"]);
    assert.deepEqual(concepts[0].hooks[0].interdits, ["miracle"]);
    assert.deepEqual(concepts[0].hooks[1].interdits, ["anti-âge"]);
    assert.deepEqual(concepts[0].hooks[2].interdits, []);
  } finally {
    faux.etat.hooksInterdits = [];
  }
});

test("un concept se corrige à la main sans toucher aux autres", async () => {
  const { id } = await propose();
  const r = await essai.appeler("PATCH", `/api/lancements/${id}/concepts/2`, { motivation: "  Gagner du temps le matin  ", description: "" });
  assert.equal(r.code, 200);
  const [c1, c2] = r.corps.concepts;
  assert.equal(c2.motivation, "Gagner du temps le matin");
  assert.equal(c2.frein, "Frein 2");
  assert.equal(c2.description, "");
  assert.equal(c2.origine, "main");
  assert.equal(c1.motivation, "Motivation 1");
  const vide = await essai.appeler("PATCH", `/api/lancements/${id}/concepts/2`, { frein: " " });
  assert.equal(vide.code, 400);
  assert.ok(vide.corps.champs.frein);
});

test("un hook se corrige à la main", async () => {
  const { id } = await propose();
  const r = await essai.appeler("PATCH", `/api/lancements/${id}/concepts/3/hooks/2`, { texte: "Votre peau dit merci" });
  assert.equal(r.code, 200);
  assert.deepEqual(r.corps.concepts[2].hooks.map((h: any) => h.texte), ["Hook 3.1", "Votre peau dit merci", "Hook 3.3"]);
  const trop = await essai.appeler("PATCH", `/api/lancements/${id}/concepts/3/hooks/2`, { texte: "x".repeat(301) });
  assert.equal(trop.code, 400);
  const hors = await essai.appeler("PATCH", `/api/lancements/${id}/concepts/4/hooks/1`, { texte: "Hors grille" });
  assert.equal(hors.code, 404);
});

test("un concept se redemande seul : ses hooks changent, les autres concepts restent", async () => {
  const { id } = await propose();
  await essai.appeler("PATCH", `/api/lancements/${id}/concepts/1/hooks/1`, { texte: "Correction gardée" });
  const r = await essai.appeler("POST", `/api/lancements/${id}/concepts/2/redemander`);
  assert.equal(r.code, 200);
  const [c1, c2, c3] = r.corps.concepts;
  assert.match(c2.motivation, /^Nouvelle motivation/);
  assert.equal(c2.hooks.length, 3);
  assert.notEqual(c2.hooks[0].texte, "Hook 2.1");
  assert.equal(c1.hooks[0].texte, "Correction gardée");
  assert.equal(c3.motivation, "Motivation 3");
  const d = faux.etat.demandes.at(-1)!;
  assert.equal(d.tache, "concept");
  assert.ok(d.consigne.includes("Motivation 1") && d.consigne.includes("Motivation 3"), "les autres concepts sont donnés pour éviter les doublons");
});

test("un hook se redemande seul, sans guillemets autour", async () => {
  const { id } = await propose();
  const r = await essai.appeler("POST", `/api/lancements/${id}/concepts/1/hooks/3/redemander`);
  assert.equal(r.code, 200);
  const hooks = r.corps.concepts[0].hooks.map((h: any) => h.texte);
  assert.equal(hooks[0], "Hook 1.1");
  assert.equal(hooks[1], "Hook 1.2");
  assert.match(hooks[2], /^Nouveau hook \d+$/);
  assert.equal(r.corps.concepts[1].hooks[2].texte, "Hook 2.3");
});

test("étape suivante fermée avant la validation, validation, puis plus de modification", async () => {
  const { id } = await propose();
  const avant = await essai.appeler("POST", `/api/lancements/${id}/references`);
  assert.equal(avant.code, 409);
  assert.match(avant.corps.erreur, /Validez d'abord/);

  const v = await essai.appeler("POST", `/api/lancements/${id}/validation`);
  assert.equal(v.code, 200);
  assert.equal(v.corps.lancement.etat, "concepts_valides");

  const apres = await essai.appeler("POST", `/api/lancements/${id}/references`);
  assert.equal(apres.code, 501);
  for (const [methode, chemin, corps] of [
    ["PATCH", `/api/lancements/${id}/concepts/1`, { motivation: "Trop tard" }],
    ["PATCH", `/api/lancements/${id}/concepts/1/hooks/1`, { texte: "Trop tard" }],
    ["POST", `/api/lancements/${id}/concepts/1/redemander`, undefined],
    ["POST", `/api/lancements/${id}/validation`, undefined],
    ["DELETE", `/api/lancements/${id}/concepts`, undefined],
  ] as const) {
    const r = await essai.appeler(methode, chemin, corps);
    assert.equal(r.code, 409, `${methode} ${chemin}`);
  }
});

test("validation impossible depuis le brouillon, références fermées aussi", async () => {
  const id = await pret();
  assert.equal((await essai.appeler("POST", `/api/lancements/${id}/validation`)).code, 409);
  assert.equal((await essai.appeler("POST", `/api/lancements/${id}/references`)).code, 409);
  assert.equal((await essai.appeler("POST", `/api/lancements/${id}/concepts/1/redemander`)).code, 409);
});

test("retour au brouillon : propositions effacées, réglages de nouveau modifiables, nouvelle proposition possible", async () => {
  const { id } = await propose();
  const r = await essai.appeler("DELETE", `/api/lancements/${id}/concepts`);
  assert.equal(r.code, 200);
  assert.equal(r.corps.lancement.etat, "brouillon");
  assert.equal((await essai.appeler("GET", `/api/lancements/${id}/concepts`)).corps.concepts.length, 0);
  assert.equal((await essai.appeler("PATCH", `/api/lancements/${id}`, { produit: "Crème de nuit" })).code, 200);
  const again = await essai.appeler("POST", `/api/lancements/${id}/concepts`);
  assert.equal(again.code, 200);
  assert.equal(again.corps.concepts.length, 3);
});

test("deux propositions en même temps : une seule passe", async () => {
  const id = await pret();
  const [a, b] = await Promise.all([essai.appeler("POST", `/api/lancements/${id}/concepts`), essai.appeler("POST", `/api/lancements/${id}/concepts`)]);
  assert.deepEqual([a.code, b.code].sort(), [200, 409]);
  assert.equal((await essai.appeler("GET", `/api/lancements/${id}/concepts`)).corps.concepts.length, 3);
});

test("une écriture sans l'en-tête de l'interface est refusée", async () => {
  const id = await pret();
  const r = await fetch(`${essai.url}/api/lancements/${id}/concepts`, { method: "POST" });
  assert.equal(r.status, 403);
});
