// Navigation de Creative Builds :
// - menu latéral : les étapes d'un lancement, éclairées par le « projecteur » (seul endroit animé), puis des liens simples ;
// - choix du lancement, dans l'en-tête : la liste des lancements, à ouvrir d'un clic.
import { h, s, api, dateLisible, ETATS } from "./outils.js";

const TRACES = {
  brief: ["M6.5 3h8l4 4v14h-12z", "M14 3v4.5h4.5", "M9.5 12.5h6", "M9.5 16h4"],
  elements: ["M3.5 5.5h17v13h-17z", "M3.5 15l5-4.5 4 3.5 3-2.5 5 4", "M15.5 9.2a1.2 1.2 0 1 0 0-.01"],
  workflow: ["M4 6h5v4H4z", "M15 4h5v4h-5z", "M15 16h5v4h-5z", "M9 8h3V6h3", "M12 8v10h3"],
  concepts: ["M9.5 18h5", "M10 21h4", "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"],
  videos: ["M3.5 5.5h17v13h-17z", "M10 9v6l5-3z"],
  tableau: ["M3.5 4.5h17v12h-17z", "M8 20.5l4-4 4 4", "M7 8.5h4v3H7z", "M14 9h3.5", "M14 12h2.5"],
  liste: ["M4 6h16", "M4 12h16", "M4 18h10"],
  nouveau: ["M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z", "M12 8v8", "M8 12h8"],
  referentiel: ["M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v14.5H7a2.5 2.5 0 0 0-2.5 2.5z", "M4.5 20A2.5 2.5 0 0 1 7 17.5h12.5V21H7a2.5 2.5 0 0 1-2.5-1"],
};
const icone = (nom) => s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true" }, ...(TRACES[nom] ?? []).map((d) => s("path", { d })));

// --- Projecteur : une lampe au bord du menu éclaire l'étape en cours, et glisse vers celle qu'on survole ---
function brancherProjecteur(nav) {
  const projecteur = nav.querySelector(".projecteur");
  const liens = [...nav.querySelectorAll("a")];
  const actif = () => liens.find((l) => l.getAttribute("aria-current") === "page");
  const placer = (lien) => {
    const vertical = getComputedStyle(nav).flexDirection.startsWith("column");
    nav.dataset.sens = vertical ? "vertical" : "horizontal";
    liens.forEach((l) => l.classList.toggle("eclaire", l === lien));
    if (!lien) return projecteur.style.setProperty("--o", "0");
    projecteur.style.setProperty("--x", `${vertical ? 0 : lien.offsetLeft}px`);
    projecteur.style.setProperty("--y", `${vertical ? lien.offsetTop : 0}px`);
    projecteur.style.setProperty("--l", `${lien.offsetWidth}px`);
    projecteur.style.setProperty("--h", `${lien.offsetHeight}px`);
    projecteur.style.setProperty("--o", "1");
  };
  // Sur mobile la bande d'étapes défile : l'étape ouverte est ramenée à l'écran.
  const montrerActif = () => {
    if (nav.dataset.sens === "horizontal") actif()?.scrollIntoView({ inline: "center", block: "nearest" });
  };
  for (const lien of liens) {
    lien.addEventListener("pointerenter", () => placer(lien));
    lien.addEventListener("focus", () => placer(lien));
  }
  nav.addEventListener("pointerleave", () => placer(actif()));
  nav.addEventListener("focusout", (e) => {
    if (!nav.contains(e.relatedTarget)) placer(actif());
  });
  // Premier placement sans glissement, puis le faisceau suit.
  projecteur.classList.add("sans-transition");
  requestAnimationFrame(() => {
    placer(actif());
    montrerActif();
    requestAnimationFrame(() => projecteur.classList.remove("sans-transition"));
  });
  const surTaille = () => placer(actif());
  window.addEventListener("resize", surTaille);
  document.fonts?.ready.then(surTaille);
  return {
    // Changer d'étape sans reconstruire le menu.
    marquer(cle) {
      for (const l of liens) {
        if (l.dataset.etape === cle) l.setAttribute("aria-current", "page");
        else l.removeAttribute("aria-current");
      }
      placer(actif());
      montrerActif();
    },
    nettoyer: () => window.removeEventListener("resize", surTaille),
  };
}

const laterale = () => document.getElementById("laterale");
let projecteurActuel = null;

// Liens généraux, sans animation : ils mènent hors d'un lancement.
function navGenerale(courant) {
  const lien = (cle, href, texte) => h("a", { href, "aria-current": cle === courant ? "page" : null }, icone(cle), h("span", { texte }));
  return h(
    "nav",
    { class: "nav-generale", "aria-label": "Creative Builds" },
    lien("liste", "#/", "Tous les lancements"),
    lien("nouveau", "#/nouveau", "Créer un lancement"),
    lien("referentiel", "#/referentiel", "Référentiel des hooks"),
  );
}

// Menu latéral hors d'un lancement (liste, référentiel).
export function lateraleGenerale(courant) {
  projecteurActuel?.nettoyer();
  projecteurActuel = null;
  laterale().replaceChildren(navGenerale(courant));
}

// Menu latéral d'un lancement : ses étapes, du brief au tableau blanc.
// etapes : [{ cle, nom, href, ouverte, aide }]. Rend marquer(cle) pour changer d'étape sans tout reconstruire.
export function lateraleLancement({ titre, sousTitre, badge, etapes, actuelle }) {
  projecteurActuel?.nettoyer();
  const contenu = (e, i) => [icone(e.cle), h("span", { class: "nom-etape" }, h("span", { class: "rang-etape", texte: `${i + 1}` }), e.nom)];
  const nav = h(
    "nav",
    { class: "nav-etapes", "aria-label": "Étapes du lancement" },
    h("span", { class: "projecteur", "aria-hidden": "true" }),
    ...etapes.map((e, i) =>
      e.ouverte
        ? h("a", { href: e.href, "data-etape": e.cle, "aria-current": e.cle === actuelle ? "page" : null }, ...contenu(e, i))
        : h("span", { class: "etape-fermee", "aria-disabled": "true", title: e.aide }, ...contenu(e, i), h("span", { class: "masque", texte: ` : ${e.aide}` })),
    ),
  );
  laterale().replaceChildren(
    h(
      "div",
      { class: "laterale-projet" },
      h("p", { class: "laterale-titre", texte: titre }),
      sousTitre ? h("p", { class: "laterale-sous-titre", texte: sousTitre }) : null,
      badge,
    ),
    nav,
    navGenerale(null),
  );
  projecteurActuel = brancherProjecteur(nav);
  return projecteurActuel;
}

// --- Choix du lancement (coin haut gauche, après le nom de l'outil) ---
export function choixLancement(conteneur) {
  const libelle = h("span", { class: "libelle-lancement", texte: "Choisir un lancement" });
  const bouton = h(
    "button",
    { type: "button", class: "bouton-lancement", popovertarget: "menu-lancements" },
    libelle,
    s("svg", { viewBox: "0 0 24 24", "aria-hidden": "true", class: "chevron" }, s("path", { d: "M7 10l5 5 5-5" })),
  );
  const liste = h("ul", { class: "liste-lancements" });
  const menu = h(
    "div",
    { id: "menu-lancements", class: "menu-lancements", popover: "auto", role: "dialog", "aria-label": "Choisir un lancement" },
    h("p", { class: "menu-titre", texte: "Lancements" }),
    liste,
    h("div", { class: "menu-pied" }, h("a", { href: "#/", texte: "Tous les lancements" }), h("a", { class: "bouton bouton-principal", href: "#/nouveau", texte: "Créer un lancement" })),
  );
  conteneur.replaceChildren(bouton, menu);
  let actuel = null;

  menu.addEventListener("beforetoggle", async (e) => {
    if (e.newState !== "open") return;
    const r = bouton.getBoundingClientRect();
    menu.style.top = `${r.bottom + 8}px`;
    menu.style.left = `${Math.max(12, Math.min(r.left, window.innerWidth - 412))}px`;
    liste.replaceChildren(h("li", { class: "aide", texte: "Chargement…" }));
    try {
      const { lancements } = await api("GET", "/api/lancements");
      liste.replaceChildren(
        ...(lancements.length
          ? lancements.map((l) =>
              h(
                "li",
                {},
                h(
                  "a",
                  { href: `#/lancement/${l.id}`, "aria-current": l.id === actuel ? "page" : null },
                  h("span", { class: "lancement-client", texte: l.client }),
                  h("span", { class: "lancement-produit", texte: l.produit }),
                  h("span", { class: "lancement-meta" }, h("span", { class: `etat etat-${l.etat}`, texte: ETATS[l.etat] ?? l.etat }), h("span", { texte: dateLisible(l.modifie_le) })),
                ),
              ),
            )
          : [h("li", { class: "aide", texte: "Aucun lancement pour l'instant." })]),
      );
    } catch (erreur) {
      liste.replaceChildren(h("li", { class: "alerte", texte: erreur.message }));
    }
  });
  // Un lien choisi ferme le menu.
  menu.addEventListener("click", (e) => {
    if (e.target.closest("a")) menu.hidePopover();
  });

  return {
    // lancement : l'objet ouvert ; null hors d'un lancement ; "nouveau" pendant la création.
    actualiser(lancement) {
      actuel = lancement?.id ?? null;
      libelle.replaceChildren(
        lancement?.id
          ? h("span", { class: "libelle-double" }, h("strong", { texte: lancement.client }), h("span", { class: "libelle-produit", texte: lancement.produit }))
          : document.createTextNode(lancement === "nouveau" ? "Nouveau lancement" : "Choisir un lancement"),
      );
    },
  };
}
