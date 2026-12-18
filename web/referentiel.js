// Référentiel des hooks : d'où il vient, import du fichier téléchargé depuis l'artefact de Mélissa, et lecture du tableau.
import { h, api, dateLisible } from "./outils.js";

export async function vueReferentiel() {
  document.title = "Référentiel des hooks · Creative Builds";
  const r = await api("GET", "/api/referentiel");
  const message = h("p", { class: "message", role: "status" });
  const fichier = h("input", { type: "file", accept: ".json,application/json", class: "masque", "aria-label": "Importer le référentiel téléchargé (fichier .json)" });
  const etiquette = h("label", { class: "bouton bouton-principal" }, fichier, h("span", { texte: "Importer le référentiel" }));
  fichier.addEventListener("change", async () => {
    const choisi = fichier.files?.[0];
    if (!choisi) return;
    etiquette.setAttribute("aria-busy", "true");
    message.classList.remove("alerte");
    try {
      let donnees;
      try {
        donnees = JSON.parse(await choisi.text());
      } catch {
        throw new Error("Ce fichier n'est pas un référentiel téléchargé depuis l'artefact « Référentiel des hooks ».");
      }
      const maj = await api("POST", "/api/referentiel", donnees);
      contenu.replaceChildren(...dessiner(maj));
      message.textContent = "Référentiel importé.";
    } catch (e) {
      message.textContent = e.message;
      message.classList.add("alerte");
    } finally {
      etiquette.removeAttribute("aria-busy");
      fichier.value = "";
    }
  });

  const contenu = h("div", {}, ...dessiner(r));
  return [
    h("h1", { texte: "Référentiel des hooks" }),
    h(
      "section",
      { class: "carte" },
      h("p", { class: "aide", texte: "Le référentiel dit, pour chaque typologie de concept, quels hooks Creative Builds propose en Hook 1, 2 et 3, et ceux que le créateur peut prendre à la place. Mélissa le tient à jour dans un artefact claude.ai." }),
      h("ol", { class: "etapes-import" },
        h("li", {}, "Ouvrez ", h("a", { href: r.etat.adresse_artefact, target: "_blank", rel: "noopener", texte: "le référentiel de Mélissa" }), " dans claude.ai."),
        h("li", { texte: "Cliquez sur « Télécharger pour Creative Builds »." }),
        h("li", { texte: "Importez ici le fichier téléchargé." }),
      ),
      h("div", { class: "actions" }, etiquette, message),
    ),
    contenu,
  ];
}

function dessiner({ referentiel, etat, incompletes }) {
  const hooks = new Map(referentiel.typologies_hook.map((x) => [x.id, x]));
  const origine =
    etat.source === "depart"
      ? "Référentiel de départ livré avec l'application : importez celui de Mélissa pour avoir la dernière version."
      : `Importé le ${dateLisible(etat.importe_le)} par ${etat.importe_par}${etat.modifie_le ? `, modifié par Mélissa le ${dateLisible(etat.modifie_le)}` : ""}.`;
  const lignes = referentiel.typologies_concept.map((c) => {
    const liens = referentiel.matrice.filter((l) => l.concept === c.id);
    const rang = (n) => hooks.get(liens.find((l) => l.rang === n)?.hook);
    const autres = liens.filter((l) => l.rang === null).map((l) => hooks.get(l.hook)?.nom).filter(Boolean);
    return h(
      "article",
      { class: "typologie" },
      h("h3", { texte: c.nom }),
      c.description ? h("p", { class: "aide", texte: c.description }) : null,
      h("ol", { class: "rangs" }, ...[1, 2, 3].map((n) => {
        const x = rang(n);
        return h("li", { title: x?.formule || null }, h("span", { class: "rang-hook", texte: `Hook ${n}` }), x ? h("span", { texte: x.nom }) : h("span", { class: "manque", texte: "à choisir par Mélissa" }));
      })),
      autres.length ? h("p", { class: "aide", texte: `Autorisés à la place : ${autres.join(", ")}.` }) : null,
    );
  });
  return [
    h("p", { class: "aide origine-referentiel", texte: `${origine} ${referentiel.typologies_concept.length} typologies de concept, ${referentiel.typologies_hook.length} typologies de hook.` }),
    incompletes.length ? h("p", { class: "manque", texte: `Sans leurs trois hooks : ${incompletes.join(", ")}.` }) : null,
    h("div", { class: "grille-typologies" }, ...lignes),
  ].filter(Boolean);
}
