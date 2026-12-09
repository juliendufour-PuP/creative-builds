// JETABLE (ticket 09) : piste A, gabarit HTML et CSS rendu par Chromium sans écran.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import os from "node:os";
import { PLACEMENTS, HOOK, FORET, IPS, DUREE, POLICE, LOGO, SORTIES, animation, preparerExemples, composerVideo, suivreMemoire, chronometrer } from "./commun.mjs";

const NAVIGATEUR = process.env.CHROMIUM ?? `${os.homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell`;

function page({ l, h, zone }, { fond, fixe }) {
  const px = (part, sur) => Math.round(part * sur);
  return `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Proto; src: url(data:font/ttf;base64,${POLICE.toString("base64")}); font-weight: 700; }
html, body { margin: 0; background: transparent; }
.cadre { position: relative; width: ${l}px; height: ${h}px; overflow: hidden; font-family: Proto; font-weight: 700; }
.fond { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.voile { position: absolute; inset: 40% 0 0 0; background: linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.7)); opacity: var(--hook, 1); }
.logo { position: absolute; top: ${px(zone.haut, h)}px; left: ${px(zone.cotes, l)}px; width: 120px; height: 120px; }
.hook { position: absolute; left: ${px(zone.cotes, l)}px; right: ${px(zone.cotes, l)}px; bottom: ${px(zone.bas, h)}px; color: #fff; font-size: 84px; line-height: 1.08; text-wrap: balance; opacity: var(--hook, 1); transform: translateY(var(--dy, 0px)); }
.fin { position: absolute; inset: 0; background: ${FORET}; display: flex; align-items: center; justify-content: center; opacity: var(--fin, 0); }
.fin img { width: 360px; height: 360px; }
</style><div class="cadre">
${fond ? `<img class="fond" src="${fond}">` : ""}
<div class="voile"></div>
${fixe ? `<img class="logo" src="${LOGO}">` : ""}
<div class="hook">${HOOK}</div>
${fixe ? "" : `<div class="fin"><img src="${LOGO}"></div>`}
</div>`;
}

const exemples = preparerExemples();
const memoire = suivreMemoire();
const navigateur = await chronometrer("Chromium : démarrage", () => chromium.launch({ executablePath: NAVIGATEUR }));

for (const nom of ["fil", "story"]) {
  const p = PLACEMENTS[nom];
  await chronometrer(`Chromium : image ${nom} ${p.l}x${p.h}`, async () => {
    const onglet = await navigateur.newPage({ viewport: { width: p.l, height: p.h } });
    await onglet.setContent(page(p, { fond: exemples.image, fixe: true }), { waitUntil: "load" });
    await onglet.evaluate(() => document.fonts.ready);
    writeFileSync(`${SORTIES}chromium-${nom}.png`, await onglet.screenshot({ type: "png" }));
    await onglet.close();
  });
}

await chronometrer(`Chromium : vidéo Reel ${DUREE} s`, async () => {
  const p = PLACEMENTS.reel;
  const onglet = await navigateur.newPage({ viewport: { width: p.l, height: p.h } });
  await onglet.setContent(page(p, { fixe: false }), { waitUntil: "load" });
  await onglet.evaluate(() => document.fonts.ready);
  async function* images() {
    let precedent = null;
    let image = null;
    for (let i = 0; i < IPS * DUREE; i++) {
      const etat = animation(i / IPS);
      const cle = JSON.stringify(etat);
      // Une image identique à la précédente n'est pas recalculée.
      if (cle !== precedent) {
        await onglet.evaluate((e) => {
          const s = document.documentElement.style;
          s.setProperty("--hook", e.hook);
          s.setProperty("--dy", `${e.dy}px`);
          s.setProperty("--fin", e.fin);
        }, etat);
        image = await onglet.screenshot({ type: "png", omitBackground: true });
        precedent = cle;
      }
      yield image;
    }
  }
  await composerVideo(exemples.video, images(), `${SORTIES}chromium-reel.mp4`);
  await onglet.close();
});

await navigateur.close();
console.log(`${"Chromium : mémoire au plus haut".padEnd(34)} ${memoire()} Mo`);
