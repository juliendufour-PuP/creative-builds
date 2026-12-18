// Interface de Creative Builds : liste des lancements, réglage d'un lancement et schéma du workflow.
import { h, api, dateLisible, dollars, ETATS } from "./outils.js";
import { carteElements, carteMarque } from "./client.js";
import { dessinerSchema } from "./schema.js";
import { carteConcepts } from "./concepts.js";
import { vueReferentiel } from "./referentiel.js";
import { carteMotion } from "./motion.js";
import { vueTableau } from "./tableau.js";
import { lateraleGenerale, lateraleLancement, choixLancement } from "./navigation.js";

const page = document.getElementById("page");
const compte = document.getElementById("compte");
const choix = choixLancement(document.getElementById("choix-lancement"));
let reglages = null;
// Écran affiché : un lancement change d'étape sans être reconstruit.
let ecran = null;

const cle = (c) => `${c.concept}.${c.hook}.${c.placement}`;

// Ce qu'un écran a branché (observateurs) est défait quand on le quitte.
let nettoyages = [];
const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function afficher(...elements) {
  nettoyages.splice(0).forEach((f) => f());
  const poser = () => {
    page.replaceChildren(...elements);
    page.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  if (document.startViewTransition && !reduit() && !document.hidden) {
    // Fondu abandonné (onglet masqué, navigation rapide) : l'écran est posé quand même, rien à signaler.
    const fondu = document.startViewTransition(poser);
    fondu.ready.catch(() => {});
    fondu.finished.catch(() => {});
  } else poser();
}

const classeEtat = (etat) => `etat etat-${etat}${["brouillon", "valise_prete", "attente_accord"].includes(etat) ? "" : " etat-cours"}`;

// Parcours d'un lancement : six étapes, l'état en base dit laquelle est en cours.
// « Vidéos motion design » : étape d'essai (HyperFrames), ouverte dès que les concepts sont validés.
const ETAPES = ["Brouillon", "Concepts et hooks", "Vidéos motion design", "Images de référence", "Déclinaison", "Relecture", "Valise prête"];
const POSITIONS = {
  brouillon: [0, ""],
  concepts_proposes: [1, "à valider"],
  concepts_valides: [2, "essai"],
  references_proposees: [3, "à valider"],
  references_validees: [3, "validées"],
  declinaison: [4, "en cours"],
  relecture: [5, ""],
  valise_prete: [6, ""],
};
// Avancement d'un lancement, en segments : un par étape du parcours.
function avancement(etat) {
  const position = POSITIONS[etat];
  if (!position) return null;
  const [rang] = position;
  return h(
    "span",
    { class: "avancement", role: "img", "aria-label": `Étape ${rang + 1} sur ${ETAPES.length} : ${ETAPES[rang]}` },
    ...ETAPES.map((_, i) => h("i", { class: i < rang ? "fait" : i === rang ? "en-cours" : null })),
  );
}

const alerte = (message) => h("p", { class: "alerte", role: "alert", texte: message });

async function chargerReglages() {
  reglages ??= await api("GET", "/api/reglages");
  return reglages;
}

// Import d'un lancement exporté par un collègue (fichier .json).
function boutonImport() {
  const fichier = h("input", { type: "file", accept: ".json,application/json", class: "masque", "aria-label": "Importer un lancement exporté (fichier .json)" });
  const etiquette = h("label", { class: "bouton" }, fichier, h("span", { texte: "Importer un lancement" }));
  fichier.addEventListener("change", async () => {
    const choisi = fichier.files?.[0];
    if (!choisi) return;
    etiquette.setAttribute("aria-busy", "true");
    try {
      let donnees;
      try {
        donnees = JSON.parse(await choisi.text());
      } catch {
        throw new Error("Ce fichier n'est pas un lancement exporté de Creative Builds.");
      }
      const r = await api("POST", "/api/lancements/import", donnees);
      sessionStorage.setItem("message", "Lancement importé.");
      location.hash = `#/lancement/${r.lancement.id}`;
    } catch (e) {
      page.querySelector(".alerte-import")?.remove();
      page.prepend(h("p", { class: "alerte alerte-import", role: "alert", texte: e.message }));
    } finally {
      etiquette.removeAttribute("aria-busy");
      fichier.value = "";
    }
  });
  return etiquette;
}

// --- Liste des lancements ---
async function vueListe() {
  document.title = "Lancements · Creative Builds";
  lateraleGenerale("liste");
  choix.actualiser(null);
  const { lancements } = await api("GET", "/api/lancements");
  const { leviers } = await chargerReglages();
  const nomLevier = (id) => leviers.find((l) => l.id === id)?.nom ?? id;
  const titre = h(
    "div",
    { class: "barre" },
    h("h1", { texte: "Lancements" }),
    h("div", { class: "actions" }, boutonImport(), h("a", { class: "bouton bouton-principal", href: "#/nouveau", texte: "Créer un lancement" })),
  );
  if (!lancements.length) {
    return afficher(
      titre,
      h(
        "section",
        { class: "carte vide" },
        h("h2", { texte: "Commencez votre premier lancement" }),
        h("p", { texte: "Un lancement produit 27 assets pour un client, un levier et un produit : 3 concepts, 3 hooks par concept, 3 placements par hook." }),
      ),
    );
  }
  const lignes = lancements.map((l) =>
    h(
      "tr",
      {},
      h(
        "td",
        { class: "c-client" },
        h("a", { href: `#/lancement/${l.id}`, texte: l.client }),
        h("span", { class: "c-produit", title: l.produit, texte: `${nomLevier(l.levier)} · ${l.produit}` }),
      ),
      h("td", { class: "c-etat" }, h("span", { class: classeEtat(l.etat), texte: ETATS[l.etat] ?? l.etat })),
      h("td", { class: "c-avancement", "data-libelle": "Avancement" }, avancement(l.etat)),
      h("td", { class: "c-date", "data-libelle": "Modifié le", texte: dateLisible(l.modifie_le) }),
    ),
  );
  afficher(
    titre,
    h(
      "div",
      { class: "carte carte-tableau" },
      h(
        "table",
        { class: "liste liste-condensee" },
        h("thead", {}, h("tr", {}, ...["Lancement", "État", "Avancement", "Modifié le"].map((t) => h("th", { scope: "col", texte: t })))),
        h("tbody", {}, ...lignes),
      ),
    ),
  );
}

// --- Réglage d'un lancement ---
async function vueLancement(id, etapeDemandee) {
  const tousReglages = await chargerReglages();
  const { leviers, contraintes, concepts, hooks, nb_videos_defaut, tarifs, nb_references, plafond_defaut } = tousReglages;
  const lancement = id ? (await api("GET", `/api/lancements/${id}`)).lancement : null;
  const modifiable = !lancement || lancement.etat === "brouillon";
  choix.actualiser(lancement ?? "nouveau");

  const etat = {
    levier: lancement?.levier ?? leviers[0].id,
    nbVideos: lancement?.nb_videos ?? nb_videos_defaut,
    corrections: { ...(lancement?.corrections ?? {}) },
    base: null,
    // Concepts et hooks rédigés : ils remplissent le schéma.
    concepts: null,
    enAttente: false,
  };
  const levier = () => leviers.find((l) => l.id === etat.levier);
  const total = () => concepts * hooks * levier().placements.length;

  // Champs
  const erreurs = new Map();
  const champ = (nom, libelle, controle, { aide, obligatoire } = {}) => {
    const idChamp = `champ-${nom.replace(".", "-")}`;
    controle.id = idChamp;
    controle.name = nom;
    if (!modifiable) controle.disabled = true;
    const erreur = h("p", { class: "erreur-champ", id: `${idChamp}-erreur` });
    erreurs.set(nom, { erreur, controle });
    controle.setAttribute("aria-describedby", `${idChamp}-erreur${aide ? ` ${idChamp}-aide` : ""}`);
    controle.addEventListener("input", () => {
      erreur.textContent = "";
      controle.removeAttribute("aria-invalid");
    });
    return h(
      "div",
      { class: "champ" },
      h("label", { for: idChamp }, libelle, obligatoire ? h("span", { class: "requis", texte: " (obligatoire)" }) : null),
      controle,
      aide ? h("p", { class: "aide", id: `${idChamp}-aide`, texte: aide }) : null,
      erreur,
    );
  };

  const client = h("input", { type: "text", maxlength: 120, valeur: lancement?.client ?? "", placeholder: "Maison Dupont", autocomplete: "off" });
  const selectLevier = h("select", {}, ...leviers.map((l) => h("option", { value: l.id, texte: l.nom, selected: l.id === etat.levier })));
  const produit = h("input", { type: "text", maxlength: 500, valeur: lancement?.produit ?? "", placeholder: "Sérum éclat 30 ml" });
  const objectif = h("input", { type: "text", maxlength: 500, valeur: lancement?.objectif ?? "", placeholder: "Ventes en ligne" });
  const recommandation = h("textarea", { rows: 6, maxlength: 20000, valeur: lancement?.recommandation ?? "" });
  const controlesContraintes = contraintes.map((c) => {
    const valeur = lancement?.contraintes?.[c.cle] ?? "";
    const controle = c.type === "texte_long" ? h("textarea", { rows: 3, maxlength: 2000, valeur }) : h("input", { type: c.type === "date" ? "date" : "text", maxlength: 2000, valeur });
    return { cle: c.cle, controle, bloc: champ(`contraintes.${c.cle}`, c.libelle, controle, { aide: c.aide }) };
  });

  // Éléments du client, marque, budget
  const marque = carteMarque({ lancement, modifiable });
  const elements = carteElements({ lancement, reglages: tousReglages, modifiable, surSite: () => marque.lireSiVide() });
  const plafond = h("input", { type: "number", min: 1, max: 10000, step: 1, valeur: lancement?.plafond ?? plafond_defaut, inputmode: "decimal" });
  const estimations = h("tbody", {});
  const depense = h("p", { class: "aide", role: "status" });
  const depassement = h("p", { class: "depassement", role: "status" });
  let dernier = [0, 0];
  const ligneCout = (libelle, detail, montant, total = false) =>
    h("tr", { class: total ? "ligne-total" : null }, h("th", { scope: "row", texte: libelle }), h("td", { texte: detail }), h("td", { class: "montant", texte: dollars(montant) }));
  function estimer(videos, statiques) {
    dernier = [videos, statiques];
    const couts = [nb_references * tarifs.image, statiques * tarifs.image, videos * tarifs.video];
    const somme = couts[0] + couts[1] + couts[2];
    const limite = Number(plafond.value);
    depassement.textContent =
      limite > 0 && somme > limite ? `L'estimation dépasse le plafond de ${dollars(somme - limite)} : la génération s'arrêtera en attendant votre accord.` : "";
    estimations.replaceChildren(
      ligneCout("Vidéos motion design (essai, rendues sur ce poste)", "9 vidéos", 0),
      ligneCout("Images de référence", `${nb_references} images`, couts[0]),
      ligneCout("Assets statiques", `${statiques} ${statiques > 1 ? "images" : "image"}`, couts[1]),
      ligneCout("Assets vidéo (génération FLORA)", `${videos} ${videos > 1 ? "vidéos" : "vidéo"}`, couts[2]),
      ligneCout("Total estimé", "", couts[0] + couts[1] + couts[2], true),
    );
  }
  const chargerDepense = () =>
    lancement &&
    api("GET", `/api/lancements/${lancement.id}/budget`)
      .then((b) => {
        depense.textContent = `Déjà dépensé : ${dollars(b.depense)} sur ${dollars(b.plafond)}.${b.attente_accord ? " Le plafond est atteint : la génération attend votre accord." : ""}`;
      })
      .catch(() => {});
  chargerDepense();
  plafond.addEventListener("input", () => estimer(...dernier));

  // Schéma et répartition
  const zoneSchema = h("div", { class: "zone-schema" });
  const totaux = h("p", { class: "totaux", role: "status" });
  const curseur = h("input", { type: "range", min: 0, max: total(), step: 1, valeur: etat.nbVideos, id: "curseur-videos", disabled: !modifiable });
  const valeurCurseur = h("output", { for: "curseur-videos", class: "valeur-curseur" });

  function redessiner() {
    const cases = etat.base.cases.map((c) => ({ ...c, type: etat.corrections[cle(c)] ?? c.type }));
    const videos = cases.filter((c) => c.type === "video").length;
    valeurCurseur.textContent = `${etat.nbVideos} sur ${total()}`;
    estimer(videos, cases.length - videos);
    totaux.textContent = `${videos} ${videos > 1 ? "vidéos" : "vidéo"} · ${cases.length - videos} ${cases.length - videos > 1 ? "statiques" : "statique"}`;
    const precedent = document.activeElement?.getAttribute?.("data-cle");
    const svg = dessinerSchema({
      levier: levier(),
      grille: { cases },
      produit: produit.value.trim(),
      concepts,
      hooks,
      textes: etat.concepts,
      modifiable,
      surBascule(emplacement) {
        const base = etat.base.cases.find((c) => cle(c) === cle(emplacement)).type;
        const nouveau = emplacement.type === "video" ? "statique" : "video";
        if (nouveau === base) delete etat.corrections[cle(emplacement)];
        else etat.corrections[cle(emplacement)] = nouveau;
        modifie();
        redessiner();
      },
    });
    svg.querySelectorAll(".tuile").forEach((t, i) => t.setAttribute("data-cle", cle(cases[i])));
    zoneSchema.replaceChildren(svg);
    if (precedent) svg.querySelector(`[data-cle="${precedent}"]`)?.focus();
  }

  async function chargerBase() {
    etat.base = await api("GET", `/api/grille?levier=${encodeURIComponent(etat.levier)}&videos=${etat.nbVideos}`);
    redessiner();
  }

  curseur.addEventListener("input", async () => {
    etat.nbVideos = Number(curseur.value);
    etat.corrections = {};
    await chargerBase();
  });
  selectLevier.addEventListener("change", async () => {
    etat.levier = selectLevier.value;
    etat.corrections = {};
    curseur.max = total();
    etat.nbVideos = Math.min(etat.nbVideos, total());
    curseur.value = etat.nbVideos;
    await chargerBase();
  });
  produit.addEventListener("input", () => etat.base && redessiner());

  // Concepts et hooks (le lancement doit exister)
  const concepts_ = lancement
    ? carteConcepts({
        lancement,
        enAttente: () => etat.enAttente,
        surMaj(liste) {
          etat.concepts = liste;
          if (etat.base) redessiner();
        },
        surEtat: () => naviguer(true),
      })
    : null;

  // Vidéos motion design, une fois les concepts et les hooks validés.
  const motion_ = lancement && !["brouillon", "concepts_proposes"].includes(lancement.etat) ? carteMotion({ lancement }) : null;

  // Enregistrement
  const message = h("p", { class: "message", role: "status" });
  // Export : un fichier à envoyer à un collègue, qui l'importe sur son poste.
  const exporter = lancement
    ? h("a", { class: "bouton bouton-discret", href: `/api/lancements/${lancement.id}/export`, download: "", texte: "Exporter", title: "Télécharger ce lancement pour l'envoyer à un collègue" })
    : null;
  const modifie = () => {
    if (!modifiable) return;
    etat.enAttente = true;
    message.textContent = "Modifications non enregistrées";
  };
  const enregistrer = h("button", { type: "submit", class: "bouton bouton-principal", texte: "Enregistrer le brouillon" });
  const barreActions = h("div", { class: "actions barre-actions" }, enregistrer, h("span", { class: "aide", texte: "Le brouillon garde le brief, les éléments et le budget." }));
  // Une étape = un panneau ; le tableau blanc, hors du formulaire, est l'affichage principal.
  const panneau = (cle, ...enfants) => h("div", { class: "panneau", "data-panneau": cle, hidden: true }, ...enfants);
  const tableau = lancement ? vueTableau({ lancement, nbConcepts: concepts, nbHooks: hooks }) : null;
  const formulaire = h(
    "form",
    {
      novalidate: true,
      async onsubmit(e) {
        e.preventDefault();
        if (!modifiable) return;
        message.textContent = "";
        enregistrer.setAttribute("aria-busy", "true");
        const corps = {
          client: client.value,
          levier: etat.levier,
          produit: produit.value,
          objectif: objectif.value,
          recommandation: recommandation.value,
          contraintes: Object.fromEntries(controlesContraintes.map((c) => [c.cle, c.controle.value])),
          nb_videos: etat.nbVideos,
          corrections: etat.corrections,
          plafond: Number(plafond.value),
          marque: marque.valeur(),
        };
        try {
          const reponse = lancement ? await api("PATCH", `/api/lancements/${lancement.id}`, corps) : await api("POST", "/api/lancements", corps);
          if (!lancement) {
            sessionStorage.setItem("message", "Brouillon enregistré");
            location.hash = `#/lancement/${reponse.lancement.id}/elements`;
            return;
          }
          etat.enAttente = false;
          chargerDepense();
          message.classList.remove("alerte");
          message.textContent = `Brouillon enregistré à ${new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
        } catch (erreur) {
          let premier = null;
          for (const [nom, texteErreur] of Object.entries(erreur.champs ?? {})) {
            const cible = erreurs.get(nom);
            if (!cible) continue;
            cible.erreur.textContent = texteErreur;
            cible.controle.setAttribute("aria-invalid", "true");
            premier ??= cible.controle;
          }
          message.replaceChildren(alerte(premier ? "Certains champs sont à corriger." : erreur.message));
          // Le premier champ à corriger peut être dans une autre étape : on l'ouvre.
          const panneauErreur = premier?.closest(".panneau");
          if (panneauErreur) montrer(panneauErreur.dataset.panneau, false);
          premier?.focus();
        } finally {
          enregistrer.removeAttribute("aria-busy");
        }
      },
    },
    panneau(
      "brief",
      h(
        "section",
        { class: "carte", id: "partie-lancement" },
        h("h2", { texte: "Le lancement" }),
        h(
          "div",
          { class: "grille-champs" },
          champ("client", "Client", client, { obligatoire: true }),
          champ("levier", "Levier", selectLevier, { obligatoire: true }),
          champ("produit", "Produit", produit, { obligatoire: true, aide: "Un seul produit ou une seule offre par lancement." }),
          champ("objectif", "Objectif de campagne", objectif, { obligatoire: true }),
        ),
        champ("recommandation", "Recommandation de Creative Intelligence", recommandation, { aide: "Collez ici la recommandation telle qu'elle a été rendue." }),
      ),
      h("section", { class: "carte", id: "partie-contraintes" }, h("h2", { texte: "Contraintes" }), h("div", { class: "grille-champs" }, ...controlesContraintes.map((c) => c.bloc))),
    ),
    panneau("elements", elements, marque.element),
    panneau(
      "workflow",
      h(
        "section",
        { class: "carte", id: "partie-workflow" },
        h("h2", { texte: "Aperçu du workflow" }),
        h("p", {
          class: "aide",
          texte: modifiable
            ? "Rien n'est encore produit. Le schéma montre ce que le lancement va créer : 3 concepts, 9 hooks et 27 assets."
            : "Le schéma se remplit au fil des étapes : concepts et hooks d'abord, puis images et vidéos.",
        }),
        h("div", { class: "reglage-videos" }, h("label", { for: "curseur-videos", texte: "Nombre de vidéos" }), curseur, valeurCurseur),
        zoneSchema,
        h("div", { class: "legende" }, h("span", { class: "legende-video", texte: "Vidéo" }), h("span", { class: "legende-statique", texte: "Statique" }), totaux),
        modifiable ? h("p", { class: "aide", texte: "Cliquez sur un emplacement pour le basculer entre vidéo et statique. Déplacer le curseur efface ces corrections." }) : null,
      ),
      h(
        "section",
        { class: "carte", id: "partie-budget" },
        h("h2", { texte: "Budget" }),
        h("p", {
          class: "aide",
          texte: "Les vidéos motion design de l'essai sont rendues sur ce poste, sans frais. Les autres lignes estiment la génération FLORA (images de référence et 27 assets), pas encore branchée : elle s'arrêtera au plafond et attendra votre accord pour continuer.",
        }),
        h(
          "table",
          { class: "couts" },
          h("thead", {}, h("tr", {}, h("th", { scope: "col", texte: "Étape" }), h("th", { scope: "col", texte: "Volume" }), h("th", { scope: "col", class: "montant", texte: "Coût estimé" }))),
          estimations,
        ),
        h("p", { class: "aide", texte: "Tarifs estimés, pas encore mesurés sur une valise réelle. La rédaction des concepts et des hooks n'est pas comptée." }),
        depassement,
        h("div", { class: "champ champ-court" }, champ("plafond", "Plafond de dépense, en dollars", plafond)),
        depense,
      ),
    ),
    concepts_ ? panneau("concepts", concepts_) : null,
    motion_ ? panneau("videos", motion_) : null,
    barreActions,
  );
  elements.id = "partie-elements";
  marque.element.id = "partie-marque";
  // Les éléments du client s'enregistrent à chaque ajout : ils ne comptent pas comme une modification en attente.
  formulaire.addEventListener("input", (e) => {
    if (!elements.contains(e.target)) modifie();
  });

  // Étapes du lancement, du brief au tableau blanc : le menu latéral les ouvre une par une.
  const racine = lancement ? `#/lancement/${lancement.id}` : "#/nouveau";
  const etapes = [
    { cle: "brief", nom: "Brief", ouverte: true },
    { cle: "elements", nom: "Éléments et marque", ouverte: true },
    { cle: "workflow", nom: "Workflow et budget", ouverte: true },
    { cle: "concepts", nom: "Concepts et hooks", ouverte: Boolean(concepts_), aide: "Enregistrez d'abord le brief." },
    { cle: "videos", nom: "Vidéos", ouverte: Boolean(motion_), aide: "Après la validation des concepts et des hooks." },
    { cle: "tableau", nom: "Tableau blanc", ouverte: Boolean(tableau), aide: "Enregistrez d'abord le brief." },
  ].map((e) => ({ ...e, href: `${racine}/${e.cle}` }));
  const defaut = tableau ? "tableau" : "brief";
  const menu = lateraleLancement({
    titre: lancement ? lancement.client : "Nouveau lancement",
    sousTitre: lancement?.produit,
    badge: lancement ? h("span", { class: classeEtat(lancement.etat), texte: ETATS[lancement.etat] ?? lancement.etat }) : null,
    etapes,
  });
  const titreEtape = h("h1", { tabindex: "-1" });
  const panneaux = [...formulaire.querySelectorAll(".panneau")];
  const panneauTableau = tableau ? h("div", { class: "panneau panneau-tableau", "data-panneau": "tableau", hidden: true }, tableau.element) : null;
  if (panneauTableau) panneaux.push(panneauTableau);
  let actuelle = null;

  function montrer(cle, focus = true) {
    const etape = etapes.find((e) => e.cle === cle && e.ouverte) ?? etapes.find((e) => e.cle === defaut);
    if (actuelle === "tableau" && etape.cle !== "tableau") tableau.quitter();
    actuelle = etape.cle;
    for (const p of panneaux) p.hidden = p.dataset.panneau !== etape.cle;
    barreActions.hidden = !modifiable || !["brief", "elements", "workflow"].includes(etape.cle);
    page.classList.toggle("page-tableau", etape.cle === "tableau");
    titreEtape.textContent = etape.nom;
    document.title = `${etape.nom} · ${lancement ? lancement.client : "Nouveau lancement"} · Creative Builds`;
    menu.marquer(etape.cle);
    if (etape.cle === "tableau") tableau.montrer();
    if (focus) {
      window.scrollTo(0, 0);
      titreEtape.focus({ preventScroll: true });
    }
  }

  afficher(
    h(
      "div",
      { class: "barre barre-etape" },
      h("div", {}, h("p", { class: "surtitre-etape", texte: lancement ? `${lancement.client} · ${lancement.produit}` : "Nouveau lancement" }), titreEtape),
      h("div", { class: "actions" }, message, exporter),
    ),
    formulaire,
    panneauTableau,
  );
  nettoyages.push(() => tableau?.quitter());
  ecran = { cle: lancement ? lancement.id : "nouveau", defaut, montrer };
  montrer(etapeDemandee ?? defaut, false);
  const enAttente = sessionStorage.getItem("message");
  if (enAttente) {
    message.textContent = enAttente;
    sessionStorage.removeItem("message");
  }
  await chargerBase();
}

// --- Navigation ---
async function naviguer(forcer = false) {
  const route = location.hash.replace(/^#/, "") || "/";
  const lancement = /^\/lancement\/([0-9a-f-]{36})(?:\/([a-z]+))?$/i.exec(route);
  const nouveau = /^\/nouveau(?:\/([a-z]+))?$/.exec(route);
  const cle = lancement ? lancement[1] : nouveau ? "nouveau" : null;
  const etape = lancement ? lancement[2] : nouveau?.[1];
  // Même lancement, autre étape : le menu latéral change d'étape sans recharger.
  if (forcer !== true && cle && ecran?.cle === cle) return ecran.montrer(etape ?? ecran.defaut);
  ecran = null;
  page.classList.remove("page-tableau");
  try {
    if (route === "/") await vueListe();
    else if (nouveau) await vueLancement(null, etape);
    else if (route === "/referentiel") {
      lateraleGenerale("referentiel");
      choix.actualiser(null);
      afficher(...(await vueReferentiel()));
    } else if (lancement) await vueLancement(lancement[1], etape);
    else {
      lateraleGenerale(null);
      afficher(h("h1", { texte: "Page introuvable" }), h("p", {}, h("a", { href: "#/", texte: "Retour aux lancements" })));
    }
  } catch (erreur) {
    const texte =
      erreur.code === 404 ? "Ce lancement n'existe pas." :
      erreur.code === 503 || erreur.code === 500 ? "La base de données ne répond pas. Réessayez dans un instant." :
      "Le serveur ne répond pas. Rechargez la page.";
    lateraleGenerale(null);
    afficher(h("h1", { texte: "Lancements" }), alerte(texte), h("p", {}, h("a", { href: "#/", texte: "Retour aux lancements" })));
  }
}

window.addEventListener("hashchange", () => naviguer());
api("GET", "/api/moi")
  .then((moi) => {
    compte.textContent = moi.acces === "local" ? `Poste local (${moi.email})` : moi.email;
  })
  .catch(() => {});
naviguer();
