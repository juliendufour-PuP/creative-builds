// JETABLE (ticket 09) : piste B, gabarit décrit en objets, mis en page par Satori et dessiné par resvg, sans navigateur.
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { writeFileSync } from "node:fs";
import { PLACEMENTS, HOOK, FORET, IPS, DUREE, POLICE, LOGO, SORTIES, animation, preparerExemples, composerVideo, suivreMemoire, chronometrer } from "./commun.mjs";

const e = (type, style, children, props = {}) => ({ type, props: { style, children, ...props } });

function gabarit({ l, h, zone }, { fond, fixe, etat = { hook: 1, dy: 0, fin: 0 } }) {
  const px = (part, sur) => Math.round(part * sur);
  return e("div", { display: "flex", position: "relative", width: l, height: h, fontFamily: "Proto", fontWeight: 700 }, [
    fond ? e("img", { position: "absolute", top: 0, left: 0, width: l, height: h, objectFit: "cover" }, undefined, { src: fond, width: l, height: h }) : null,
    e("div", { position: "absolute", left: 0, top: px(0.4, h), width: l, height: h - px(0.4, h), backgroundImage: "linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0.7))", opacity: etat.hook }),
    fixe ? e("img", { position: "absolute", top: px(zone.haut, h), left: px(zone.cotes, l) }, undefined, { src: LOGO, width: 120, height: 120 }) : null,
    e("div", { position: "absolute", left: px(zone.cotes, l), bottom: px(zone.bas, h), width: l - 2 * px(zone.cotes, l), color: "#fff", fontSize: 84, lineHeight: 1.08, textWrap: "balance", opacity: etat.hook, transform: `translateY(${etat.dy}px)` }, HOOK),
    fixe ? null : e("div", { position: "absolute", top: 0, left: 0, width: l, height: h, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: FORET, opacity: etat.fin }, [e("img", {}, undefined, { src: LOGO, width: 360, height: 360 })]),
  ].filter(Boolean));
}

async function dessiner(placement, options) {
  const svg = await satori(gabarit(placement, options), { width: placement.l, height: placement.h, fonts: [{ name: "Proto", data: POLICE, weight: 700, style: "normal" }] });
  return new Resvg(svg, { fitTo: { mode: "width", value: placement.l }, font: { loadSystemFonts: false } }).render().asPng();
}

const exemples = preparerExemples();
const memoire = suivreMemoire();

for (const nom of ["fil", "story"]) {
  const p = PLACEMENTS[nom];
  await chronometrer(`Satori : image ${nom} ${p.l}x${p.h}`, async () => writeFileSync(`${SORTIES}satori-${nom}.png`, await dessiner(p, { fond: exemples.image, fixe: true })));
}

await chronometrer(`Satori : vidéo Reel ${DUREE} s`, async () => {
  async function* images() {
    let precedent = null;
    let image = null;
    for (let i = 0; i < IPS * DUREE; i++) {
      const etat = animation(i / IPS);
      const cle = JSON.stringify(etat);
      if (cle !== precedent) {
        image = await dessiner(PLACEMENTS.reel, { fixe: false, etat });
        precedent = cle;
      }
      yield image;
    }
  }
  await composerVideo(exemples.video, images(), `${SORTIES}satori-reel.mp4`);
});

console.log(`${"Satori : mémoire au plus haut".padEnd(34)} ${memoire()} Mo`);
