// Gabarit HyperFrames d'une vidéo de motion design : 1080 × 1920, trois scènes de texte puis un écran de fin
// avec le logo et l'appel à l'action. Module pur : il écrit le HTML, le rendu est fait par rendeur-hyperframes.ts.
// Format HyperFrames (v0.10) : racine data-composition-id, scènes en class="clip" avec data-start / data-duration,
// une timeline GSAP en pause enregistrée dans window.__timelines.
import type { Scenario, Scene } from "./redaction.ts";

export const LARGEUR = 1080;
export const HAUTEUR = 1920;
export const DUREES_SCENES = [2.6, 2.3, 2.3];
export const DUREE_FIN = 1.9;
export const DUREE_TOTALE = Math.round((DUREES_SCENES.reduce((a, b) => a + b, 0) + DUREE_FIN) * 10) / 10;
export const GSAP = "https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js";

export type Entrees = {
  scenario: Scenario;
  palette: string[];
  // Chemins relatifs au dossier du projet (« assets/logo.png »), ou null.
  logo: string | null;
  photos: string[];
  client: string;
  // Mentions obligatoires du lancement, posées telles quelles sur l'écran de fin (jamais réécrites par Claude).
  mention?: string | null;
};

// Plusieurs lignes de mentions deviennent une seule ligne, séparée par des points médians.
export function texteMention(brut: string | null | undefined): string {
  return (brut ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" · ");
}

const echapperHtml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const HEX = /^#[0-9a-f]{6}$/i;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contraste = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// Texte blanc ou presque noir, celui qui se lit le mieux sur le fond.
export const encre = (fond: string) => (contraste(fond, "#ffffff") >= contraste(fond, "#141414") ? "#ffffff" : "#141414");

// Couleurs de la vidéo à partir de la palette du client : un fond principal assez soutenu, un second fond qui
// s'en distingue, et une couleur d'accent lisible sur le fond principal.
export function couleurs(palette: string[]) {
  const liste = palette.filter((c) => HEX.test(c)).map((c) => c.toLowerCase());
  const parSoutien = [...liste].sort((a, b) => luminance(a) - luminance(b));
  const principal = parSoutien.find((c) => luminance(c) < 0.35) ?? parSoutien[0] ?? "#203b32";
  const second = liste.find((c) => c !== principal && contraste(c, principal) >= 1.6) ?? (luminance(principal) < 0.2 ? "#f3f1ea" : "#141414");
  const accent = liste.find((c) => c !== principal && contraste(c, principal) >= 3) ?? encre(principal);
  return { principal, second, accent };
}

function texteAnime(s: Scene, id: string) {
  const t = echapperHtml(s.texte);
  if (s.animation === "mot_a_mot") return s.texte.split(/\s+/).map((m) => `<span class="mot">${echapperHtml(m)}</span>`).join(" ");
  if (s.animation === "machine") return [...s.texte].map((c) => (c === " " ? " " : `<span class="lettre">${echapperHtml(c)}</span>`)).join("");
  return `<span id="${id}-bloc">${t}</span>`;
}

// Taille du texte selon sa longueur : un hook court s'affiche plus gros.
const taille = (texte: string) => (texte.length <= 22 ? 128 : texte.length <= 40 ? 104 : texte.length <= 60 ? 88 : 74);

function tweensScene(s: Scene, id: string, debut: number, duree: number) {
  const t0 = (debut + 0.15).toFixed(2);
  const lignes: string[] = [];
  switch (s.animation) {
    case "glissement":
      lignes.push(`tl.fromTo("#${id}-bloc", { x: -260, opacity: 0 }, { x: 0, opacity: 1, duration: 0.7, ease: "power3.out" }, ${t0});`);
      break;
    case "zoom":
      lignes.push(`tl.fromTo("#${id}-bloc", { scale: 0.55, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, ease: "back.out(1.6)" }, ${t0});`);
      break;
    case "mot_a_mot":
      lignes.push(`tl.fromTo("#${id} .mot", { y: 50, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.14, ease: "power2.out" }, ${t0});`);
      break;
    case "machine":
      lignes.push(`tl.fromTo("#${id} .lettre", { opacity: 0 }, { opacity: 1, duration: 0.01, stagger: ${Math.min(0.05, 1.1 / Math.max(1, s.texte.length)).toFixed(3)}, ease: "none" }, ${t0});`);
      break;
    default:
      lignes.push(`tl.fromTo("#${id}-bloc", { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "power3.out" }, ${t0});`);
  }
  lignes.push(`tl.fromTo("#${id} .trait", { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "power2.inOut" }, ${(debut + 0.45).toFixed(2)});`);
  if (s.fond === "photo") lignes.push(`tl.fromTo("#${id} .photo", { scale: 1.12 }, { scale: 1, duration: ${duree}, ease: "none" }, ${debut.toFixed(2)});`);
  lignes.push(`tl.to("#${id} .contenu", { opacity: 0, duration: 0.25, ease: "power1.in" }, ${(debut + duree - 0.25).toFixed(2)});`);
  return lignes;
}

// --- Style UGC : sous-titres mot à mot, comme un créateur qui parle face caméra ---
const tailleUgc = (texte: string) => (texte.length <= 30 ? 84 : texte.length <= 55 ? 72 : 62);
const motsUgc = (texte: string) => texte.split(/\s+/).filter(Boolean);

function sceneUgc(s: Scene, id: string, debut: number, duree: number, piste: number, photo: string | null, fond: string) {
  const mots = motsUgc(s.texte).map((m, i) => `<span class="mot m${i}">${echapperHtml(m)}</span>`).join(" ");
  return `  <section id="${id}" class="clip scene" data-start="${debut}" data-duration="${duree}" data-track-index="${piste}" style="background:${fond}">
    ${photo ? `<img class="photo" src="${echapperHtml(photo)}" alt="" />` : ""}<div class="voile-ugc"></div>
    <div class="sous-titre"><p class="phrase" style="font-size:${tailleUgc(s.texte)}px">${mots}</p></div>
  </section>`;
}

// Chaque mot arrive à son tour et reste surligné (couleur d'accent) le temps d'être « dit ».
function tweensUgc(s: Scene, id: string, debut: number, duree: number, accent: string) {
  const n = motsUgc(s.texte).length;
  const t0 = debut + 0.1;
  const pas = Math.min(0.34, (duree - 0.5) / Math.max(1, n));
  const lignes = [
    `tl.fromTo("#${id} .mot", { opacity: 0, y: 24, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.18, stagger: ${pas.toFixed(3)}, ease: "back.out(2)" }, ${t0.toFixed(2)});`,
  ];
  for (let i = 0; i < n; i++) {
    const t = t0 + i * pas;
    lignes.push(`tl.set("#${id} .m${i}", { backgroundColor: "${accent}", color: "${encre(accent)}" }, ${t.toFixed(2)});`);
    if (i < n - 1) lignes.push(`tl.set("#${id} .m${i}", { backgroundColor: "rgba(0,0,0,0)", color: "#ffffff" }, ${(t + pas).toFixed(2)});`);
  }
  // Image tenue à la main : léger zoom et dérive.
  lignes.push(`tl.fromTo("#${id} .photo", { scale: 1.06, x: -12, y: 6 }, { scale: 1.14, x: 12, y: -6, duration: ${duree}, ease: "none" }, ${debut.toFixed(2)});`);
  lignes.push(`tl.to("#${id} .sous-titre", { opacity: 0, duration: 0.2, ease: "power1.in" }, ${(debut + duree - 0.2).toFixed(2)});`);
  return lignes;
}

export function composerHtml(e: Entrees): string {
  const c = couleurs(e.palette);
  const debuts: number[] = [];
  DUREES_SCENES.reduce((t, d) => (debuts.push(t), t + d), 0);
  const debutFin = DUREES_SCENES.reduce((a, b) => a + b, 0);

  const ugc = e.scenario.style === "ugc";
  const scenes = e.scenario.scenes.map((s, i) => {
    const id = `scene${i + 1}`;
    // En UGC, une photo du client sert de fond dès qu'il y en a : on « filme » chez lui.
    const photo = (s.fond === "photo" || ugc) && e.photos.length ? e.photos[i % e.photos.length] : null;
    if (ugc) return sceneUgc(s, id, debuts[i], DUREES_SCENES[i], i, photo, c.principal);
    const fond = s.fond === "contraste" ? c.second : c.principal;
    const couleurTexte = photo ? "#ffffff" : encre(fond);
    const trait = photo ? "#ffffff" : s.fond === "contraste" ? encre(fond) : c.accent;
    return `  <section id="${id}" class="clip scene" data-start="${debuts[i]}" data-duration="${DUREES_SCENES[i]}" data-track-index="${i}" style="background:${fond}">
    ${photo ? `<img class="photo" src="${echapperHtml(photo)}" alt="" /><div class="voile"></div>` : ""}
    <div class="contenu" style="color:${couleurTexte}">
      <p class="texte" style="font-size:${taille(s.texte)}px">${texteAnime(s, id)}</p>
      <div class="trait" style="background:${trait}"></div>
    </div>
  </section>`;
  });

  const tweens = e.scenario.scenes.flatMap((s, i) =>
    ugc ? tweensUgc(s, `scene${i + 1}`, debuts[i], DUREES_SCENES[i], c.accent) : tweensScene(s, `scene${i + 1}`, debuts[i], DUREES_SCENES[i]),
  );
  const fondFin = c.principal;
  const mention = texteMention(e.mention);
  const logo = e.logo
    ? `<div class="cadre-logo"><img id="logo" src="${echapperHtml(e.logo)}" alt="${echapperHtml(e.client)}" /></div>`
    : `<p id="logo" class="nom-client" style="color:${encre(fondFin)}">${echapperHtml(e.client)}</p>`;

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<title>${echapperHtml(e.client)}</title>
<script src="${GSAP}"></script>
<style>
  body { margin: 0; }
  #root { position: relative; width: ${LARGEUR}px; height: ${HAUTEUR}px; overflow: hidden; background: ${c.principal}; font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif; }
  .clip { position: absolute; inset: 0; overflow: hidden; }
  .photo { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .voile { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.25) 0%, rgba(0,0,0,.62) 55%, rgba(0,0,0,.35) 100%); }
  /* Zones de sécurité des Reels : rien d'important dans les 14 % du haut ni les 35 % du bas. */
  .contenu { position: absolute; left: 90px; right: 90px; top: 330px; height: 900px; display: flex; flex-direction: column; justify-content: center; gap: 44px; }
  .texte { margin: 0; font-weight: 800; line-height: 1.08; letter-spacing: -0.01em; }
  .texte span { display: inline-block; }
  .voile-ugc { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.18) 0%, rgba(0,0,0,.05) 35%, rgba(0,0,0,.45) 70%, rgba(0,0,0,.6) 100%); }
  /* Sous-titres au-dessus des 35 % du bas réservés par les Reels. */
  .sous-titre { position: absolute; left: 80px; right: 80px; top: 860px; height: 380px; display: flex; align-items: center; justify-content: center; text-align: center; }
  .phrase { margin: 0; font-weight: 800; line-height: 1.25; color: #ffffff; text-shadow: 0 4px 0 rgba(0,0,0,.5), 0 0 20px rgba(0,0,0,.55); }
  .phrase .mot { display: inline-block; padding: 0 .1em; border-radius: 12px; }
  .trait { width: 180px; height: 14px; border-radius: 7px; transform-origin: left center; }
  #fin { background: ${fondFin}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 56px; padding-bottom: 260px; box-sizing: border-box; }
  .cadre-logo { background: #ffffff; border-radius: 40px; padding: 50px 70px; box-shadow: 0 20px 60px rgba(0,0,0,.25); }
  /* Hauteur fixe : un SVG sans dimensions s'affiche alors à sa proportion. */
  .cadre-logo #logo { height: 240px; width: auto; max-width: 600px; object-fit: contain; display: block; }
  .nom-client { margin: 0; font-size: 110px; font-weight: 800; }
  #mention { margin: 0; max-width: 860px; text-align: center; font-size: ${mention.length > 140 ? 26 : 34}px; line-height: 1.3; font-weight: 500; color: ${encre(fondFin)}; opacity: .9; }
  #appel { margin: 0; padding: 28px 56px; border-radius: 999px; background: ${c.accent}; color: ${encre(c.accent)}; font-size: 60px; font-weight: 700; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${DUREE_TOTALE}" data-width="${LARGEUR}" data-height="${HAUTEUR}" data-fps="30">
${scenes.join("\n")}
  <section id="fin" class="clip" data-start="${debutFin}" data-duration="${DUREE_FIN}" data-track-index="${scenes.length}">
    ${logo}
    <p id="appel">${echapperHtml(e.scenario.appel)}</p>
    ${mention ? `<p id="mention">${echapperHtml(mention)}</p>` : ""}
  </section>
</div>
<script>
  window.__timelines = window.__timelines || {};
  const tl = gsap.timeline({ paused: true });
  ${tweens.join("\n  ")}
  tl.fromTo("#logo", { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "back.out(1.7)" }, ${(debutFin + 0.1).toFixed(2)});
  tl.fromTo("#appel", { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: "power3.out" }, ${(debutFin + 0.45).toFixed(2)});
  ${mention ? `tl.fromTo("#mention", { opacity: 0 }, { opacity: 0.9, duration: 0.4 }, ${(debutFin + 0.7).toFixed(2)});` : ""}
  tl.to({}, { duration: 0.01 }, ${(DUREE_TOTALE - 0.01).toFixed(2)});
  window.__timelines.main = tl;
</script>
</body>
</html>
`;
}
