import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { demarrerEssai, LANCEMENT, PNG } from "./_essais.ts";
import { adresseInterdite, composerResume, ErreurLecture, extraire, extraireCouleurs, feuillesDeStyle, lireSite, type Lecture } from "./lecture-site.ts";

const PAGE = `<!doctype html><html><head>
<title>Maison Dupont &amp; Fils | Soins naturels</title>
<meta name="description" content="Des soins fabriqu&eacute;s en Normandie.">
<meta property="og:image" content="/images/partage.jpg">
<meta name="theme-color" content="#0a7d5a">
<link rel="stylesheet" href="/css/site.css"><link href="https://cdn.exemple.net/police.css" rel="stylesheet">
<style>.bouton{background:#E63946;color:#fff} h1{color:#e63946} p{color:#333333}</style>
<script>var couleur = "#123456";</script>
</head><body>
<h1>Le s&#233;rum <em>éclat</em></h1><h2>Fabriqué  en
Normandie</h2><h2>Le sérum éclat</h2>
<img src="produit.png"><img src="data:image/png;base64,AAAA"><img src='https://cdn.exemple.net/a.jpg'>
</body></html>`;

test("extraction : titre, description, titres, images, couleurs", () => {
  const l = extraire(PAGE, [".pied{background:#1d3557} a{color:#1D3557} .x{color:#f1f1f1}"], "https://www.exemple.fr/boutique/");
  assert.equal(l.titre, "Maison Dupont & Fils | Soins naturels");
  assert.equal(l.description, "Des soins fabriqués en Normandie.");
  assert.deepEqual(l.titres, ["Le sérum éclat", "Fabriqué en Normandie"]);
  assert.deepEqual(l.images, ["https://www.exemple.fr/images/partage.jpg", "https://www.exemple.fr/boutique/produit.png", "https://cdn.exemple.net/a.jpg"]);
  // La couleur de thème d'abord, puis les plus fréquentes ; ni gris, ni couleur d'un script.
  assert.deepEqual(l.couleurs, ["#0a7d5a", "#1d3557", "#e63946"]);
});

test("couleurs : formes courtes, gris écartés, limite", () => {
  assert.deepEqual(extraireCouleurs(["#f00 #F00 #ff0000 #000 #fff #777 #abcdef"]), ["#ff0000", "#abcdef"]);
  assert.deepEqual(extraireCouleurs([":root{--wp--preset--color--vivid-green-cyan: #00d084;--wp--preset--gradient--a: linear-gradient(135deg,#0693e3 0%,#9b51e0 100%);--marque:#e63946}"]), ["#e63946"]);
  assert.equal(extraireCouleurs(["#100000 #200000 #300000 #400000 #500000 #600000 #700000 #800000"]).length, 6);
});

test("feuilles de style : liens absolus, quatre au plus", () => {
  assert.deepEqual(feuillesDeStyle(PAGE, "https://www.exemple.fr/boutique/"), ["https://www.exemple.fr/css/site.css", "https://cdn.exemple.net/police.css"]);
});

test("résumé de départ", () => {
  const l: Lecture = { adresse: "", titre: "Maison Dupont", description: "Soins naturels.", titres: ["Le sérum éclat"], couleurs: [], images: [] };
  assert.equal(composerResume(l), "Maison Dupont\nSoins naturels.\n\nCe que le site met en avant :\n- Le sérum éclat");
});

test("adresses internes jamais lues", async () => {
  for (const ip of ["127.0.0.1", "10.0.0.5", "172.16.3.4", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"]) {
    assert.equal(adresseInterdite(ip), true, ip);
  }
  for (const ip of ["93.184.216.34", "8.8.8.8", "2606:2800:220:1:248:1893:25c8:1946"]) assert.equal(adresseInterdite(ip), false, ip);
  for (const adresse of ["http://127.0.0.1/", "http://localhost/", "http://[::1]/", "http://169.254.169.254/latest/meta-data/", "https://exemple.fr:8443/", "file:///etc/passwd"]) {
    await assert.rejects(lireSite(adresse), ErreurLecture, adresse);
  }
});

// --- Par l'API, avec un faux lecteur ---
const LECTURE: Lecture = {
  adresse: "https://www.exemple.fr/", titre: "Maison Dupont", description: "Soins naturels fabriqués en Normandie.",
  titres: ["Le sérum éclat", "Livraison offerte"], couleurs: ["#0a7d5a", "#e63946"], images: ["https://www.exemple.fr/a.jpg"],
};
let lus: string[] = [];
let essai: Awaited<ReturnType<typeof demarrerEssai>>;
let enPanne: Awaited<ReturnType<typeof demarrerEssai>>;
before(async () => {
  essai = await demarrerEssai("local", async (adresse) => { lus.push(adresse); return LECTURE; });
  enPanne = await demarrerEssai("local", async () => { throw new ErreurLecture("Le site ne répond pas."); });
});
after(async () => { await essai.arreter(); await enPanne.arreter(); });

const avecSite = async (e: typeof essai) => {
  const l = (await e.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;
  await e.appeler("POST", `/api/lancements/${l.id}/pieces`, { type: "site", url: "https://www.exemple.fr" });
  return l;
};

test("lecture réussie : résumé et palette proposés, puis corrigés", async () => {
  const l = await avecSite(essai);
  const r = await essai.appeler("POST", `/api/lancements/${l.id}/lecture`);
  assert.equal(r.code, 200);
  assert.equal(r.corps.lu, true);
  assert.deepEqual(lus.at(-1), "https://www.exemple.fr/");
  const m = r.corps.lancement.marque;
  assert.match(m.resume, /^Maison Dupont\nSoins naturels/);
  assert.deepEqual(m.palette, ["#0a7d5a", "#e63946"]);
  assert.equal(m.source, "site");

  const corrige = await essai.appeler("PATCH", `/api/lancements/${l.id}`, { marque: { resume: "Soins naturels, ton chaleureux.", palette: ["#0A7D5A", "#ffcc00"] } });
  assert.equal(corrige.code, 200);
  const relu = (await essai.appeler("GET", `/api/lancements/${l.id}`)).corps.lancement.marque;
  assert.equal(relu.resume, "Soins naturels, ton chaleureux.");
  assert.deepEqual(relu.palette, ["#0a7d5a", "#ffcc00"]);
  assert.equal(relu.source, "site");
  assert.deepEqual(relu.palette_site, ["#0a7d5a", "#e63946"]);
});

test("palette illisible refusée", async () => {
  const l = await avecSite(essai);
  const r = await essai.appeler("PATCH", `/api/lancements/${l.id}`, { marque: { palette: ["rouge"] } });
  assert.equal(r.code, 400);
  assert.ok(r.corps.champs["marque.palette"]);
});

test("avec une charte, la palette déjà saisie prime sur celle du site", async () => {
  const l = await avecSite(essai);
  await essai.deposer(`/api/lancements/${l.id}/pieces?type=charte&nom=charte.png`, PNG);
  await essai.appeler("PATCH", `/api/lancements/${l.id}`, { marque: { palette: ["#112233"] } });
  const m = (await essai.appeler("POST", `/api/lancements/${l.id}/lecture`)).corps.lancement.marque;
  assert.deepEqual(m.palette, ["#112233"]);
  assert.deepEqual(m.palette_site, ["#0a7d5a", "#e63946"]);
  assert.equal(m.charte, true);
});

test("sans adresse de site, la lecture est refusée", async () => {
  const l = (await essai.appeler("POST", "/api/lancements", LANCEMENT)).corps.lancement;
  assert.equal((await essai.appeler("POST", `/api/lancements/${l.id}/lecture`)).code, 400);
});

test("site illisible : le créateur est prévenu et saisit à la main", async () => {
  const l = await avecSite(enPanne);
  const r = await enPanne.appeler("POST", `/api/lancements/${l.id}/lecture`);
  assert.equal(r.code, 200);
  assert.equal(r.corps.lu, false);
  assert.match(r.corps.message, /Le site ne répond pas\. Saisissez le résumé et la palette à la main\./);
  assert.equal(r.corps.lancement.marque.erreur, "Le site ne répond pas.");
  const saisi = await enPanne.appeler("PATCH", `/api/lancements/${l.id}`, { marque: { resume: "Saisi à la main.", palette: ["#445566"] } });
  assert.equal(saisi.corps.lancement.marque.resume, "Saisi à la main.");
});
