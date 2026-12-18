// Tableau blanc d'un lancement : le workflow complet (produit, concepts, hooks, scénarios, vidéos)
// sur un fond qu'on déplace et qu'on zoome, avec des notes libres enregistrées dans la base.
import { h, s, api } from "./outils.js";

const EN_COURS = ["en_attente", "scenario", "rendu"];
const COULEURS = [
  ["citron", "Citron"],
  ["menthe", "Menthe"],
  ["rose", "Rose"],
  ["ciel", "Ciel"],
];
const ZOOM_MIN = 0.15;
const ZOOM_MAX = 2;
const DELAI_ENREGISTREMENT = 600;

// La politique de sécurité refuse l'attribut style : les positions passent par le CSSOM.
const styler = (element, styles) => (Object.assign(element.style, styles), element);

// Tableau blanc d'un lancement, affichage principal de son atelier. Tant que rien n'est rédigé,
// il montre le wireframe du workflow : des cases « à rédiger » à la place des concepts et des hooks.
export function vueTableau({ lancement, nbConcepts = 3, nbHooks = 3 }) {
  const base = `/api/lancements/${lancement.id}`;
  const statut = h("p", { class: "tableau-statut", role: "status" });
  const signaler = (texte, erreur = false) => {
    statut.textContent = texte;
    statut.classList.toggle("alerte", erreur);
  };
  const zoomTexte = h("span", { class: "tableau-zoom", "aria-live": "polite" });
  const monde = h("div", { class: "tableau-monde" });
  const fond = h("div", { class: "tableau-fond", tabindex: "0", "aria-label": "Fond du tableau : flèches pour vous déplacer" }, monde);
  const boutonNote = h("button", { type: "button", class: "bouton bouton-principal", texte: "Ajouter une note" });
  const element = h(
    "section",
    { class: "tableau", "aria-label": `Tableau blanc : ${lancement.client}` },
    h(
      "div",
      { class: "tableau-barre" },
      h("p", { class: "aide tableau-aide", texte: "Glissez le fond pour vous déplacer, molette pour zoomer, double-clic pour poser une note." }),
      h(
        "div",
        { class: "tableau-outils" },
        boutonNote,
        h("button", { type: "button", class: "bouton bouton-icone", "aria-label": "Dézoomer", texte: "−", onclick: () => zoomer(1 / 1.2) }),
        zoomTexte,
        h("button", { type: "button", class: "bouton bouton-icone", "aria-label": "Zoomer", texte: "+", onclick: () => zoomer(1.2) }),
        h("button", { type: "button", class: "bouton", texte: "Tout voir", onclick: () => toutVoir() }),
      ),
    ),
    fond,
    statut,
  );

  // --- Vue : déplacement et zoom ---
  const vue = { x: 40, y: 20, k: 1 };
  const appliquer = () => {
    monde.style.transform = `translate(${vue.x}px, ${vue.y}px) scale(${vue.k})`;
    fond.style.backgroundSize = `${24 * vue.k}px ${24 * vue.k}px`;
    fond.style.backgroundPosition = `${vue.x}px ${vue.y}px`;
    zoomTexte.textContent = `${Math.round(vue.k * 100)} %`;
  };
  const zoomerEn = (facteur, cx, cy) => {
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, vue.k * facteur));
    vue.x = cx - ((cx - vue.x) * k) / vue.k;
    vue.y = cy - ((cy - vue.y) * k) / vue.k;
    vue.k = k;
    appliquer();
  };
  const zoomer = (facteur) => zoomerEn(facteur, fond.clientWidth / 2, fond.clientHeight / 2);
  const versMonde = (clientX, clientY) => {
    const r = fond.getBoundingClientRect();
    return { x: (clientX - r.left - vue.x) / vue.k, y: (clientY - r.top - vue.y) / vue.k };
  };
  function toutVoir() {
    const elements = [...monde.querySelectorAll(".tableau-grille, .note")];
    if (!elements.length) return;
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const el of elements) {
      x1 = Math.min(x1, el.offsetLeft);
      y1 = Math.min(y1, el.offsetTop);
      x2 = Math.max(x2, el.offsetLeft + el.offsetWidth);
      y2 = Math.max(y2, el.offsetTop + el.offsetHeight);
    }
    const marge = 32;
    const k = Math.min(1, ZOOM_MAX, Math.max(ZOOM_MIN, Math.min((fond.clientWidth - 2 * marge) / (x2 - x1), (fond.clientHeight - 2 * marge) / (y2 - y1))));
    vue.k = k;
    vue.x = (fond.clientWidth - (x2 - x1) * k) / 2 - x1 * k;
    vue.y = marge - y1 * k;
    appliquer();
  }

  const interactif = (cible) => cible.closest("button, a, video, textarea, input, .note, .tableau-carte");
  let glisse = null;
  fond.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || interactif(e.target)) return;
    glisse = { x: e.clientX - vue.x, y: e.clientY - vue.y };
    fond.setPointerCapture(e.pointerId);
    fond.classList.add("tableau-glisse");
  });
  fond.addEventListener("pointermove", (e) => {
    if (!glisse) return;
    vue.x = e.clientX - glisse.x;
    vue.y = e.clientY - glisse.y;
    appliquer();
  });
  const finGlisse = () => {
    glisse = null;
    fond.classList.remove("tableau-glisse");
  };
  fond.addEventListener("pointerup", finGlisse);
  fond.addEventListener("pointercancel", finGlisse);
  fond.addEventListener(
    "wheel",
    (e) => {
      if (e.target.closest("textarea")) return;
      e.preventDefault();
      const r = fond.getBoundingClientRect();
      zoomerEn(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
  fond.addEventListener("dblclick", (e) => {
    if (interactif(e.target)) return;
    const p = versMonde(e.clientX, e.clientY);
    ajouterNote(p.x - 110, p.y - 20);
  });
  // Clavier : flèches pour se déplacer quand le fond a le focus.
  fond.addEventListener("keydown", (e) => {
    if (e.target !== fond) return;
    const pas = e.shiftKey ? 200 : 60;
    const d = { ArrowLeft: [pas, 0], ArrowRight: [-pas, 0], ArrowUp: [0, pas], ArrowDown: [0, -pas] }[e.key];
    if (!d) return;
    e.preventDefault();
    vue.x += d[0];
    vue.y += d[1];
    appliquer();
  });

  // Les enregistrements en attente partent quand on quitte le tableau (autre étape, autre écran).
  const enAttente = new Map();
  const vider = () => Promise.allSettled([...enAttente.values()].map((f) => f()));

  // --- Contenu du workflow ---
  let relier = []; // [source, cible]
  let grille = null;
  let liens = null;
  function dessinerWorkflow(concepts, motions, versions = []) {
  const parCle = new Map(motions.map((m) => [`${m.concept}-${m.hook}`, m]));
  // Toutes les vidéos créées pour chaque hook, de la plus ancienne à la plus récente.
  const versionsParCle = new Map();
  for (const v of versions) {
    const cle = `${v.concept}-${v.hook}`;
    if (!versionsParCle.has(cle)) versionsParCle.set(cle, []);
    versionsParCle.get(cle).push(v);
  }
  // Wireframe : sans concepts rédigés, des cases vides montrent ce que le lancement va produire.
  if (!concepts.length) {
    concepts = Array.from({ length: nbConcepts }, (_, i) => ({
      rang: i + 1,
      filaire: true,
      hooks: Array.from({ length: nbHooks }, (_, j) => ({ rang: j + 1 })),
    }));
  }
  grille = h("div", { class: "tableau-grille" });
  liens = s("svg", { class: "tableau-liens", "aria-hidden": "true" });
  relier = [];

  const totalHooks = concepts.reduce((n, c) => n + c.hooks.length, 0);
  ["Produit", "Concepts", "Hooks et scénarios", "Vidéos"].forEach((t, i) =>
    grille.append(styler(h("h3", { class: "tableau-colonne", texte: t }), { gridColumn: String(i + 1), gridRow: "1" })),
  );
  const contraintes = lancement.contraintes ?? {};
  const palette = lancement.marque?.palette ?? [];
  const produit = h(
    "article",
    { class: "tableau-carte carte-produit" },
    h("p", { class: "surtitre", texte: "Produit" }),
    h("h4", { texte: lancement.produit }),
    h("p", { texte: `${lancement.client} · ${lancement.objectif}` }),
    contraintes.cible ? h("p", { class: "detail" }, h("strong", { texte: "Cible : " }), contraintes.cible) : null,
    contraintes.ton ? h("p", { class: "detail" }, h("strong", { texte: "Ton : " }), contraintes.ton) : null,
    palette.length ? h("div", { class: "palette-tableau", "aria-label": `Palette : ${palette.join(", ")}` }, ...palette.map((c) => styler(h("span", { title: c }), { background: c }))) : null,
  );
  styler(produit, { gridColumn: "1", gridRow: `2 / ${totalHooks + 2}` });
  grille.append(produit);

  let ligne = 2;
  for (const c of concepts) {
    const debut = ligne;
    const carteConcept = c.filaire
      ? h("article", { class: "tableau-carte carte-concept filaire" }, h("p", { class: "surtitre", texte: `Concept ${c.rang}` }), h("p", { class: "detail", texte: "À rédiger à l'étape Concepts et hooks" }))
      : h(
          "article",
          { class: "tableau-carte carte-concept" },
          h("p", { class: "surtitre", texte: `Concept ${c.rang}` }),
          h("h4", { texte: c.motivation }),
          h("p", { class: "detail" }, h("strong", { texte: "Frein levé : " }), c.frein),
          h("p", { class: "detail" }, h("strong", { texte: "Bénéfice : " }), c.benefice),
          c.description ? h("p", { class: "detail description", texte: c.description }) : null,
        );
    styler(carteConcept, { gridColumn: "2", gridRow: `${debut} / span ${c.hooks.length}` });
    grille.append(carteConcept);
    relier.push([produit, carteConcept]);
    for (const k of c.hooks) {
      const m = parCle.get(`${c.rang}-${k.rang}`);
      const sc = m?.scenario;
      const carteHook = h(
        "article",
        { class: `tableau-carte carte-hook${k.rang === 1 ? " debut-groupe" : ""}${k.texte ? "" : " filaire"}` },
        h(
          "p",
          { class: "surtitre" },
          `Hook ${k.rang}`,
          sc ? h("span", { class: `badge-style badge-${sc.style}`, texte: sc.style === "ugc" ? "UGC" : "Affiche" }) : null,
          m?.source === "depot" && m.video ? h("span", { class: "badge-style badge-ugc", texte: "Vidéo déposée", title: m.nom_depot ?? "" }) : null,
          m?.essais > 1 ? h("span", { class: "version", texte: `version ${m.essais}` }) : null,
        ),
        k.texte ? h("h4", { texte: `« ${k.texte} »` }) : h("p", { class: "detail", texte: "À rédiger" }),
        sc?.scenes?.length ? h("ol", { class: "scenes" }, ...sc.scenes.map((x) => h("li", { texte: x.texte }))) : null,
        sc?.appel ? h("p", { class: "detail" }, h("strong", { texte: "Appel : " }), sc.appel) : null,
      );
      const liste = versionsParCle.get(`${c.rang}-${k.rang}`) ?? [];
      const enProduction = m && m.etat !== "pret" ? h("div", { class: "video-absente", texte: m.etat === "echec" ? "Échec du rendu" : "En cours" }) : null;
      const carteVideo = h(
        "article",
        { class: `tableau-carte carte-video${k.rang === 1 ? " debut-groupe" : ""}${liste.length ? "" : " filaire"}`, "aria-label": `Vidéos du concept ${c.rang}, hook ${k.rang}` },
        ...liste.map((v, i) =>
          h(
            "figure",
            { class: `version-video${v.actuelle ? " actuelle" : ""}` },
            h("video", { src: `${v.video}#t=1.6`, controls: true, preload: "metadata", playsinline: true, "aria-label": `Concept ${c.rang}, hook ${k.rang}, version ${i + 1}` }),
            h(
              "figcaption",
              { title: v.nom_depot ?? "" },
              h("span", { class: `badge-style ${v.source === "depot" ? "badge-ugc" : "badge-affiche"}`, texte: v.source === "depot" ? "Déposée" : v.scenario?.style === "ugc" ? "UGC" : "HyperFrames" }),
              ` v${i + 1}`,
              v.actuelle ? h("span", { class: "en-cours-version", texte: " · en cours" }) : null,
            ),
          ),
        ),
        enProduction,
        liste.length || enProduction ? null : h("div", { class: "video-absente", texte: "Pas encore de vidéo" }),
      );
      styler(carteHook, { gridColumn: "3", gridRow: String(ligne) });
      styler(carteVideo, { gridColumn: "4", gridRow: String(ligne) });
      grille.append(carteHook, carteVideo);
      relier.push([carteConcept, carteHook], [carteHook, carteVideo]);
      ligne++;
    }
  }
  monde.querySelector(".tableau-grille")?.remove();
  monde.querySelector(".tableau-liens")?.remove();
  monde.prepend(liens, grille);
  }

  const tracerLiens = () => {
    liens.setAttribute("width", grille.offsetWidth);
    liens.setAttribute("height", grille.offsetHeight);
    liens.replaceChildren(
      ...relier.map(([a, b]) => {
        const x1 = a.offsetLeft + a.offsetWidth;
        const y1 = a.offsetTop + a.offsetHeight / 2;
        const x2 = b.offsetLeft;
        const y2 = b.offsetTop + b.offsetHeight / 2;
        const mx = (x1 + x2) / 2;
        return s("path", { d: `M${x1} ${y1} C${mx} ${y1},${mx} ${y2},${x2} ${y2}` });
      }),
    );
  };

  // --- Notes ---
  const couche = h("div", { class: "tableau-notes" });
  monde.append(couche);

  const enregistrer = (note, champs, immediat = false) => {
    const cle = note.id;
    const envoyer = async () => {
      enAttente.delete(cle);
      try {
        const r = await api("PATCH", `${base}/notes/${note.id}`, champs);
        Object.assign(note, r.note);
        signaler("Note enregistrée.");
      } catch (e) {
        signaler(`La note n'a pas été enregistrée : ${e.message}`, true);
      }
    };
    clearTimeout(note._minuteur);
    if (immediat) return envoyer();
    enAttente.set(cle, () => (clearTimeout(note._minuteur), envoyer()));
    note._minuteur = setTimeout(envoyer, DELAI_ENREGISTREMENT);
  };

  function dessinerNote(note) {
    const zone = h("textarea", { class: "note-texte", "aria-label": "Texte de la note", maxlength: "1000", placeholder: "Votre note…", rows: "4", valeur: note.texte });
    const barre = h("div", { class: "note-barre", tabindex: "0", role: "button", "aria-label": "Déplacer la note (flèches du clavier)", title: "Glisser pour déplacer" });
    const pastilles = COULEURS.map(([cle, nom]) =>
      h("button", {
        type: "button",
        class: `note-pastille note-${cle}`,
        "aria-label": `Couleur ${nom}`,
        "aria-pressed": String(note.couleur === cle),
        onclick() {
          note.couleur = cle;
          el.className = `note note-${cle}`;
          pastilles.forEach((p, i) => p.setAttribute("aria-pressed", String(COULEURS[i][0] === cle)));
          enregistrer(note, { couleur: cle }, true);
        },
      }),
    );
    const supprimer = h("button", {
      type: "button",
      class: "note-supprimer",
      "aria-label": "Supprimer la note",
      texte: "×",
      async onclick() {
        if (zone.value.trim() && !confirm("Supprimer cette note ?")) return;
        clearTimeout(note._minuteur);
        enAttente.delete(note.id);
        try {
          await api("DELETE", `${base}/notes/${note.id}`);
          el.remove();
          signaler("Note supprimée.");
          fond.focus();
        } catch (e) {
          signaler(e.message, true);
        }
      },
    });
    barre.append(...pastilles, supprimer);
    const el = styler(h("div", { class: `note note-${note.couleur}` }, barre, zone), { left: `${note.x}px`, top: `${note.y}px` });
    zone.addEventListener("input", () => {
      note.texte = zone.value;
      enregistrer(note, { texte: zone.value });
    });
    let depart = null;
    barre.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      depart = { x: e.clientX, y: e.clientY, nx: note.x, ny: note.y };
      barre.setPointerCapture(e.pointerId);
      el.classList.add("note-deplacee");
    });
    barre.addEventListener("pointermove", (e) => {
      if (!depart) return;
      note.x = Math.round(depart.nx + (e.clientX - depart.x) / vue.k);
      note.y = Math.round(depart.ny + (e.clientY - depart.y) / vue.k);
      el.style.left = `${note.x}px`;
      el.style.top = `${note.y}px`;
    });
    const finDeplacement = () => {
      if (!depart) return;
      const bouge = note.x !== depart.nx || note.y !== depart.ny;
      depart = null;
      el.classList.remove("note-deplacee");
      if (bouge) enregistrer(note, { x: note.x, y: note.y }, true);
    };
    barre.addEventListener("pointerup", finDeplacement);
    barre.addEventListener("pointercancel", finDeplacement);
    barre.addEventListener("keydown", (e) => {
      if (e.target !== barre) return;
      const pas = e.shiftKey ? 50 : 10;
      const d = { ArrowLeft: [-pas, 0], ArrowRight: [pas, 0], ArrowUp: [0, -pas], ArrowDown: [0, pas] }[e.key];
      if (!d) return;
      e.preventDefault();
      note.x += d[0];
      note.y += d[1];
      el.style.left = `${note.x}px`;
      el.style.top = `${note.y}px`;
      enregistrer(note, { x: note.x, y: note.y });
    });
    couche.append(el);
    return { el, zone };
  }

  async function ajouterNote(x, y) {
    try {
      const { note } = await api("POST", `${base}/notes`, { texte: "", x: Math.round(x), y: Math.round(y) });
      dessinerNote(note).zone.focus();
      signaler("Note ajoutée.");
    } catch (e) {
      signaler(e.message, true);
    }
  }
  boutonNote.addEventListener("click", () => {
    const p = versMonde(fond.getBoundingClientRect().left + fond.clientWidth / 2, fond.getBoundingClientRect().top + fond.clientHeight / 2);
    ajouterNote(p.x - 110 + Math.random() * 40, p.y - 60 + Math.random() * 40);
  });

  // Chaque affichage relit le workflow et les notes : les vidéos ont pu avancer entre-temps.
  let premier = true;
  async function montrer() {
    await vider();
    signaler("Chargement du tableau…");
    let concepts, motions, notes, videos;
    try {
      [{ concepts }, { motions }, { notes }, { videos }] = await Promise.all([
        api("GET", `${base}/concepts`),
        api("GET", `${base}/motions`),
        api("GET", `${base}/notes`),
        api("GET", `${base}/videos`).catch(() => ({ videos: [] })),
      ]);
    } catch (e) {
      signaler(e.message, true);
      return;
    }
    dessinerWorkflow(concepts, motions, videos);
    couche.replaceChildren();
    notes.forEach(dessinerNote);
    appliquer();
    requestAnimationFrame(() => {
      tracerLiens();
      if (premier) toutVoir();
      premier = false;
      signaler(
        !concepts.length
          ? "Wireframe du workflow : il se remplit au fil des étapes."
          : notes.length ? `${notes.length} note${notes.length > 1 ? "s" : ""} sur le tableau.` : "Aucune note pour l'instant.",
      );
    });
    document.fonts?.ready.then(tracerLiens);
  }

  return { element, montrer, quitter: vider };
}
