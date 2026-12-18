// Schéma du workflow : produit → concepts → hooks → emplacements par placement.
// Filaire tant que rien n'est produit ; chaque emplacement indique s'il sera une vidéo ou un statique.
import { s } from "./outils.js";

const LARGEUR = 760;
const X = { produit: 8, concept: 138, hook: 318, tuiles: 470 };
const TAILLES = { "4:5": [26, 32], "9:16": [19, 34], "1:1": [28, 28], "16:9": [36, 20] };

const courbe = (x1, y1, x2, y2) => s("path", { class: "lien", d: `M${x1} ${y1} C${(x1 + x2) / 2} ${y1},${(x1 + x2) / 2} ${y2},${x2} ${y2}` });
const texte = (x, y, contenu, classe = "libelle") => s("text", { x, y, class: classe, "text-anchor": "middle", texte: contenu });
const couper = (chaine, max) => (chaine.length > max ? `${chaine.slice(0, max - 1)}…` : chaine);

// options : { levier, grille, produit, concepts, hooks, textes (concepts rédigés, ou null), modifiable, surBascule(case) }
export function dessinerSchema(options) {
  const { levier, grille, produit, concepts, hooks, textes, modifiable, surBascule } = options;
  const pas = 46;
  const hauteurConcept = hooks * pas + 10;
  const haut = 44;
  const hauteur = haut + concepts * hauteurConcept + 8;
  const svg = s("svg", { class: "schema", viewBox: `0 0 ${LARGEUR} ${hauteur}`, role: "group", "aria-label": "Schéma du workflow" });

  const ecart = (LARGEUR - X.tuiles - 20) / levier.placements.length;
  const xPlacement = (i) => X.tuiles + ecart * i + ecart / 2;

  svg.append(texte(X.produit + 55, 20, "Produit", "colonne"), texte(X.concept + 70, 20, "Concepts", "colonne"), texte(X.hook + 55, 20, "Hooks", "colonne"));
  levier.placements.forEach((p, i) => svg.append(texte(xPlacement(i), 14, p.nom, "colonne"), texte(xPlacement(i), 29, p.ratio, "ratio")));

  const milieu = haut + (concepts * hauteurConcept) / 2;
  const liens = s("g", {});
  const noeuds = s("g", {});
  svg.append(liens, noeuds);

  noeuds.append(
    s("rect", { class: "noeud noeud-plein", x: X.produit, y: milieu - 34, width: 110, height: 68 }),
    texte(X.produit + 55, milieu - 4, "Produit", "titre-noeud"),
    texte(X.produit + 55, milieu + 14, couper(produit || "À préciser", 16)),
  );

  const parCle = new Map(grille.cases.map((c) => [`${c.concept}.${c.hook}.${c.placement}`, c]));

  for (let c = 1; c <= concepts; c++) {
    const cy = haut + (c - 1) * hauteurConcept + hauteurConcept / 2;
    liens.append(courbe(X.produit + 110, milieu, X.concept, cy));
    const redige = textes?.find((t) => t.rang === c);
    noeuds.append(
      s(
        "g",
        {},
        redige ? s("title", { texte: `Concept ${c} : ${redige.motivation}` }) : null,
        s("rect", { class: `noeud ${redige ? "noeud-plein" : "noeud-filaire"}`, x: X.concept, y: cy - 30, width: 140, height: 60 }),
        texte(X.concept + 70, cy - 4, `Concept ${c}`, "titre-noeud"),
        texte(X.concept + 70, cy + 14, redige ? couper(redige.motivation, 24) : "Motivation, frein, bénéfice"),
      ),
    );
    for (let k = 1; k <= hooks; k++) {
      const hy = cy + (k - (hooks + 1) / 2) * pas;
      liens.append(courbe(X.concept + 140, cy, X.hook, hy), courbe(X.hook + 110, hy, X.tuiles, hy));
      const hook = redige?.hooks.find((x) => x.rang === k);
      noeuds.append(
        s(
          "g",
          {},
          hook ? s("title", { texte: `Hook ${k} : ${hook.texte}` }) : null,
          s("rect", { class: `noeud ${hook ? "noeud-plein" : "noeud-filaire"}`, x: X.hook, y: hy - 15, width: 110, height: 30 }),
          texte(X.hook + 55, hy + 4, hook ? couper(hook.texte, 18) : `Hook ${k}`),
        ),
      );
      levier.placements.forEach((p, i) => {
        const emplacement = parCle.get(`${c}.${k}.${p.id}`);
        if (!emplacement) return;
        const [l, ht] = TAILLES[p.ratio] ?? [24, 30];
        const x = xPlacement(i) - l / 2;
        const video = emplacement.type === "video";
        const nom = `Concept ${c}, hook ${k}, ${p.nom} : ${video ? "vidéo" : "statique"}`;
        const tuile = s(
          "g",
          {
            class: `tuile ${video ? "tuile-video" : "tuile-statique"}${modifiable ? " tuile-active" : ""}`,
            role: modifiable ? "button" : "img",
            tabindex: modifiable ? "0" : null,
            "aria-label": modifiable ? `${nom}. Activer pour basculer.` : nom,
          },
          s("title", { texte: nom }),
          s("rect", { x, y: hy - ht / 2, width: l, height: ht }),
          video ? s("path", { class: "lecture", d: `M${xPlacement(i) - 3} ${hy - 5} l8 5 l-8 5 z` }) : null,
        );
        if (modifiable) {
          tuile.addEventListener("click", () => surBascule(emplacement));
          tuile.addEventListener("keydown", (e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            surBascule(emplacement);
          });
        }
        noeuds.append(tuile);
      });
    }
  }
  return svg;
}
