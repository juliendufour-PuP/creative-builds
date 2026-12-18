import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai, fauxMoteur, fauxRendeur, LANCEMENT, PNG } from "./_essais.ts";
import { attendreFile } from "./motion.ts";
import { composerHtml, couleurs, encre } from "./composition-motion.ts";
import { lireScenario } from "./redaction.ts";
import { messageRendu } from "./rendeur-hyperframes.ts";

const faux = fauxMoteur();
const rendu = fauxRendeur();
let essai: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => {
  essai = await demarrerEssai("local", undefined, faux.moteur, rendu.rendeur);
});
after(async () => {
  await attendreFile();
  await essai.arreter();
});

// Lancement aux concepts validés, avec un logo et une photo du client.
async function valide() {
  const l = (
    await essai.appeler("POST", "/api/lancements", {
      ...LANCEMENT,
      contraintes: { mentions_obligatoires: "Livraison offerte dès 40 €\nEn France métropolitaine" },
      marque: { resume: "", palette: ["#203b32", "#e8fe8a", "#ffffff"] },
    })
  ).corps.lancement;
  await essai.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "https://www.exemple.fr" });
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=logo&nom=logo.png`, PNG, "image/png");
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=contenu&nom=photo.png`, PNG, "image/png");
  assert.equal((await essai.appeler("POST", `/api/lancements/${l.id}/concepts`)).code, 200);
  assert.equal((await essai.appeler("POST", `/api/lancements/${l.id}/validation`)).code, 200);
  return l.id as string;
}

test("gabarit : texte échappé, format HyperFrames, logo et photo", () => {
  const html = composerHtml({
    scenario: {
      style: "affiche",
      scenes: [
        { texte: "Un <hook> & rien d'autre", animation: "mot_a_mot", fond: "photo" },
        { texte: "Deuxième", animation: "machine", fond: "contraste" },
        { texte: "Troisième", animation: "zoom", fond: "couleur" },
      ],
      appel: "Découvrir",
    },
    palette: ["#203b32", "#e8fe8a"],
    logo: "assets/logo.png",
    photos: ["assets/photo-1.png"],
    client: "Maison <Dupont>",
  });
  assert.match(html, /data-composition-id="main"/);
  assert.match(html, /window\.__timelines\.main = tl/);
  assert.match(html, /&lt;hook&gt;/);
  assert.doesNotMatch(html, /<hook>/);
  assert.match(html, /src="assets\/logo\.png"/);
  assert.match(html, /src="assets\/photo-1\.png"/);
  assert.equal((html.match(/class="clip/g) ?? []).length, 4);
  assert.doesNotMatch(html, /id="mention"/);
  const avecMention = composerHtml({
    scenario: { style: "affiche", scenes: [{ texte: "A", animation: "zoom", fond: "couleur" }, { texte: "B", animation: "zoom", fond: "couleur" }, { texte: "C", animation: "zoom", fond: "couleur" }], appel: "Voir" },
    palette: [],
    logo: null,
    photos: [],
    client: "X",
    mention: "Offre <valable>\n\n Dès 40 € ",
  });
  assert.match(avecMention, /<p id="mention">Offre &lt;valable&gt; · Dès 40 €<\/p>/);
});

test("gabarit UGC : sous-titres mot à mot sur la photo du client, au-dessus de la zone du bas", () => {
  const html = composerHtml({
    scenario: {
      style: "ugc",
      scenes: [
        { texte: "Je l'ai offerte à <ma> sœur", animation: "zoom", fond: "couleur" },
        { texte: "Elle sent la forêt", animation: "zoom", fond: "couleur" },
        { texte: "Coulée à la main", animation: "zoom", fond: "couleur" },
      ],
      appel: "Voir",
    },
    palette: ["#2f4a3a", "#c8732e"],
    logo: null,
    photos: ["assets/photo-1.png"],
    client: "X",
  });
  assert.equal((html.match(/class="sous-titre"/g) ?? []).length, 3);
  assert.match(html, /<span class="mot m4">&lt;ma&gt;<\/span>/);
  // La photo sert de fond même si la scène demandait une couleur.
  assert.equal((html.match(/src="assets\/photo-1\.png"/g) ?? []).length, 3);
  assert.match(html, /tl\.set\("#scene1 \.m0", \{ backgroundColor: "#ffffff"/);
  assert.doesNotMatch(html, /class="contenu"/);
});

test("couleurs lisibles tirées de la palette", () => {
  assert.equal(encre("#203b32"), "#ffffff");
  assert.equal(encre("#e8fe8a"), "#141414");
  const c = couleurs(["#e8fe8a", "#203b32"]);
  assert.equal(c.principal, "#203b32");
  assert.equal(c.accent, "#e8fe8a");
  assert.ok(couleurs([]).principal.startsWith("#"));
});

test("scénario : la scène 1 porte le hook validé, valeurs inconnues remplacées, pas de photo sans photo", () => {
  const s = lireScenario(
    { scenes: [{ texte: "Autre", animation: "zoom", fond: "photo" }, { texte: "B", animation: "x", fond: "photo" }, { texte: "C", animation: "machine", fond: "couleur" }], appel: "« Voir »" },
    "Le vrai hook",
    0,
  );
  assert.equal(s.scenes[0].texte, "Le vrai hook");
  assert.equal(s.scenes[1].animation, "apparition");
  assert.equal(s.scenes[0].fond, "couleur");
  assert.equal(s.appel, "Voir");
  assert.equal(s.style, "affiche");
  assert.equal(lireScenario({ style: "ugc", scenes: [{ texte: "A" }, { texte: "B" }, { texte: "C" }], appel: "Voir" }, "h", 1).style, "ugc");
  assert.throws(() => lireScenario({ scenes: [], appel: "x" }, "h", 0));
});

test("message de rendu lisible", () => {
  assert.match(messageRendu("✗ ffmpeg_not_found"), /FFmpeg/);
  assert.match(messageRendu("@hf-progress {}\nError: boom"), /boom/);
});

test("vidéos fermées tant que les concepts ne sont pas validés", async () => {
  const l = (await essai.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;
  const r = await essai.appeler("POST", `/api/lancements/${l.id}/motions`);
  assert.equal(r.code, 409);
  assert.match(r.corps.erreur, /Validez/);
});

test("génération : 9 vidéos produites, scénario enregistré, vidéo servie avec plages", async () => {
  const id = await valide();
  const r = await essai.appeler("POST", `/api/lancements/${id}/motions`);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.motions.length, 9);
  await attendreFile();
  const liste = (await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps;
  assert.equal(liste.en_cours, false);
  assert.deepEqual([...new Set(liste.motions.map((m: any) => m.etat))], ["pret"]);
  const m = liste.motions.find((x: any) => x.concept === 2 && x.hook === 3);
  assert.equal(m.scenario.scenes[0].texte, "Hook 2.3");
  assert.equal(m.scenario.scenes[0].fond, "photo");
  // Le HTML envoyé au rendu contient le hook, le logo et la photo du client.
  assert.ok(rendu.etat.html.some((h) => h.includes("Hook 2.3") && h.includes("assets/logo.png") && h.includes("assets/photo-1.png")));
  // La mention obligatoire est posée telle quelle sur l'écran de fin de chaque vidéo.
  assert.ok(rendu.etat.html.slice(-9).every((h) => h.includes("Livraison offerte dès 40 € · En France métropolitaine")));
  const video = await fetch(essai.url + m.video);
  assert.equal(video.status, 200);
  assert.equal(video.headers.get("content-type"), "video/mp4");
  const partie = await fetch(essai.url + m.video, { headers: { range: "bytes=0-3" } });
  assert.equal(partie.status, 206);
  assert.equal(await partie.text(), "faux");
  const telechargement = await fetch(`${essai.url}${m.video}&telecharger=1`);
  assert.equal(telechargement.status, 200);
  assert.match(telechargement.headers.get("content-disposition") ?? "", /^attachment;.*Maison%20Dupont%20-%20concept%202%20-%20hook%203\.mp4/);
  // L'export garde la trace des vidéos (sans les fichiers).
  const exporte = (await essai.appeler("GET", `/api/lancements/${id}/export`)).corps;
  assert.equal(exporte.motions.length, 9);
  assert.equal(exporte.motions.find((x: any) => x.concept === 2 && x.hook === 3).scenario.scenes[0].texte, "Hook 2.3");
  assert.equal(exporte.motions[0].fichier, undefined);
  // Chaque vidéo part avec son fichier ; le faux rendu n'est pas un vrai MP4, l'import le laissera de côté.
  assert.equal(exporte.videos.length, 9);
  assert.ok(exporte.videos.every((v: any) => v.contenu && v.actuelle));
  // Relancer ne refait pas les vidéos prêtes.
  const avant = rendu.etat.html.length;
  await essai.appeler("POST", `/api/lancements/${id}/motions`);
  await attendreFile();
  assert.equal(rendu.etat.html.length, avant);
});

test("échec puis nouvelle version avec consigne", async () => {
  const id = await valide();
  rendu.etat.echecs = 1;
  await essai.appeler("POST", `/api/lancements/${id}/motions`);
  await attendreFile();
  let liste = (await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions;
  const rate = liste.find((m: any) => m.etat === "echec");
  assert.ok(rate);
  assert.match(rate.message, /HyperFrames/);
  const r = await essai.appeler("POST", `/api/lancements/${id}/motions/${rate.concept}/${rate.hook}`, { consigne: "Plus de rythme" });
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  await attendreFile();
  liste = (await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions;
  const refait = liste.find((m: any) => m.concept === rate.concept && m.hook === rate.hook);
  assert.equal(refait.etat, "pret");
  assert.equal(refait.consigne, "Plus de rythme");
  assert.equal(refait.essais, 2);
  assert.ok(faux.etat.demandes.some((d) => d.tache === "motion" && d.consigne.includes("Plus de rythme")));
});

test("rendu indisponible : message clair, rien n'est lancé", async () => {
  const id = await valide();
  rendu.etat.ok = false;
  try {
    const r = await essai.appeler("POST", `/api/lancements/${id}/motions`);
    assert.equal(r.code, 503);
    assert.match(r.corps.erreur, /FFmpeg/);
    assert.equal((await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions.length, 0);
  } finally {
    rendu.etat.ok = true;
  }
});

test("rouvrir les concepts validés, redemander un concept avec une consigne : ses vidéos seules sont à refaire, en UGC", async () => {
  const id = await valide();
  await essai.appeler("POST", `/api/lancements/${id}/motions`);
  await attendreFile();
  // Rouvrir n'est possible que sur des concepts validés.
  const r = await essai.appeler("POST", `/api/lancements/${id}/reouverture`);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  assert.equal(r.corps.lancement.etat, "concepts_proposes");
  assert.equal((await essai.appeler("POST", `/api/lancements/${id}/reouverture`)).code, 409);
  const longue = await essai.appeler("POST", `/api/lancements/${id}/concepts/3/redemander`, { consigne: "x".repeat(501) });
  assert.equal(longue.code, 400);
  const nouveau = await essai.appeler("POST", `/api/lancements/${id}/concepts/3/redemander`, { consigne: "Un concept UGC : un influenceur parle du produit" });
  assert.equal(nouveau.code, 200, JSON.stringify(nouveau.corps));
  assert.equal(nouveau.corps.concepts[2].description, "Concept UGC, un influenceur parle du produit");
  assert.ok(faux.etat.demandes.some((d) => d.tache === "concept" && d.consigne.includes("un influenceur parle du produit")));
  // Les vidéos du concept 3 sont oubliées, les autres restent.
  const restantes = (await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions;
  assert.equal(restantes.length, 6);
  assert.ok(restantes.every((m: any) => m.concept !== 3));
  // Un hook corrigé à la main perd aussi sa vidéo.
  await essai.appeler("PATCH", `/api/lancements/${id}/concepts/1/hooks/2`, { texte: "Hook corrigé" });
  assert.equal((await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions.length, 5);
  assert.equal((await essai.appeler("POST", `/api/lancements/${id}/validation`)).code, 200);
  const avant = rendu.etat.html.length;
  await essai.appeler("POST", `/api/lancements/${id}/motions`);
  await attendreFile();
  assert.equal(rendu.etat.html.length - avant, 4);
  const liste = (await essai.appeler("GET", `/api/lancements/${id}/motions`)).corps.motions;
  assert.equal(liste.length, 9);
  assert.ok(liste.filter((m: any) => m.concept === 3).every((m: any) => m.scenario.style === "ugc"));
  assert.equal(liste.find((m: any) => m.concept === 1 && m.hook === 1).scenario.style, "affiche");
  assert.ok(rendu.etat.html.slice(-3).every((h) => h.includes('class="sous-titre"')));
});

// Début d'un vrai MP4 : une boîte « ftyp ».
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(32, 1)]);

test("vidéo déposée sur un hook, puis export et import avec les fichiers", async () => {
  const id = await valide();
  // Pas un MP4 : refusé.
  assert.equal((await essai.deposer(`/api/lancements/${id}/motions/3/1/video?nom=x.mp4`, Buffer.from("pas une vidéo"), "application/octet-stream")).code, 415);
  const r = await essai.deposer(`/api/lancements/${id}/motions/3/1/video?nom=${encodeURIComponent("ugc-hook-1.mp4")}`, MP4, "application/octet-stream");
  // Une deuxième vidéo devient une nouvelle version : la première est gardée.
  const MP4_2 = Buffer.concat([MP4, Buffer.from("v2")]);
  assert.equal(r.code, 200, JSON.stringify(r.corps));
  const m = r.corps.motions.find((x: any) => x.concept === 3 && x.hook === 1);
  assert.equal(m.etat, "pret");
  assert.equal(m.source, "depot");
  assert.equal(m.nom_depot, "ugc-hook-1.mp4");
  const servie = await fetch(essai.url + m.video);
  assert.equal(servie.status, 200);
  assert.deepEqual(Buffer.from(await servie.arrayBuffer()), MP4);
  assert.equal((await essai.deposer(`/api/lancements/${id}/motions/3/1/video?nom=v2.mp4`, MP4_2, "application/octet-stream")).code, 200);
  const versions = (await essai.appeler("GET", `/api/lancements/${id}/videos`)).corps.videos;
  assert.deepEqual(versions.map((v: any) => [v.nom_depot, v.actuelle]), [["ugc-hook-1.mp4", false], ["v2.mp4", true]]);
  assert.deepEqual(Buffer.from(await (await fetch(essai.url + versions[0].video)).arrayBuffer()), MP4);

  // L'export emporte le fichier, l'import le recrée sur l'autre lancement.
  const exporte = (await essai.appeler("GET", `/api/lancements/${id}/export`)).corps;
  const ligne = exporte.videos.find((x: any) => x.concept === 3 && x.hook === 1);
  assert.equal(Buffer.from(ligne.contenu, "base64").toString("latin1", 4, 8), "ftyp");
  const importe = await essai.appeler("POST", "/api/lancements/import", exporte);
  assert.equal(importe.code, 201, JSON.stringify(importe.corps));
  const recrees = (await essai.appeler("GET", `/api/lancements/${importe.corps.lancement.id}/motions`)).corps.motions;
  assert.equal(recrees.length, 1);
  assert.equal(recrees[0].source, "depot");
  const copie = await fetch(essai.url + recrees[0].video);
  assert.deepEqual(Buffer.from(await copie.arrayBuffer()), MP4_2);
  const versionsImportees = (await essai.appeler("GET", `/api/lancements/${importe.corps.lancement.id}/videos`)).corps.videos;
  assert.deepEqual(versionsImportees.map((v: any) => [v.nom_depot, v.actuelle]), [["ugc-hook-1.mp4", false], ["v2.mp4", true]]);
});

test("dépôt refusé tant que les concepts ne sont pas validés", async () => {
  const l = (await essai.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;
  assert.equal((await essai.deposer(`/api/lancements/${l.id}/motions/1/1/video`, MP4, "application/octet-stream")).code, 409);
});
