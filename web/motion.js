// Vidéos de motion design (essai HyperFrames) : une par couple concept + hook validé.
// Le Claude Code du poste écrit chaque scénario, HyperFrames rend la vidéo sur le poste, sans frais.
import { h, api } from "./outils.js";

const TAILLE_MAX_VIDEO = 200 * 1024 * 1024;

const LIBELLES = {
  en_attente: "En attente",
  scenario: "Claude écrit le scénario",
  rendu: "Rendu HyperFrames",
  pret: "Prête",
  echec: "Échec",
};
const EN_COURS = ["en_attente", "scenario", "rendu"];

// options : { lancement } (concepts et hooks validés)
export function carteMotion({ lancement }) {
  let concepts = [];
  const base = `/api/lancements/${lancement.id}`;
  const etatMoteur = h("p", { class: "aide", role: "status" });
  const message = h("p", { class: "message", role: "status" });
  const lancer = h("button", { type: "button", class: "bouton bouton-principal", texte: "Générer les 9 vidéos" });
  const grille = h("div", { class: "grille-motions" });
  const section = h(
    "section",
    { class: "carte", id: "partie-motion" },
    h("h2", { texte: "Vidéos motion design" }),
    h("p", {
      class: "aide",
      texte: "Une vidéo verticale de 9 secondes par hook : Claude écrit le scénario à partir du concept, puis HyperFrames l'anime aux couleurs, avec le logo et les photos du client. Le rendu se fait sur ce poste, sans frais. Vous pouvez fermer la page pendant la production.",
    }),
    etatMoteur,
    h("div", { class: "actions" }, lancer),
    message,
    grille,
  );
  const signaler = (texte, erreur = false) => {
    message.textContent = texte;
    message.classList.toggle("alerte", erreur);
  };
  let minuteur = null;
  // Les lecteurs vidéo déjà posés sont gardés d'un rafraîchissement à l'autre (la lecture n'est pas coupée).
  const lecteurs = new Map();
  const consignesOuvertes = new Set();

  api("GET", "/api/motion")
    .then((d) => {
      etatMoteur.textContent = d.message;
      etatMoteur.classList.toggle("alerte", !d.ok);
      if (!d.ok) lancer.disabled = true;
    })
    .catch(() => {});

  lancer.addEventListener("click", async () => {
    lancer.setAttribute("aria-busy", "true");
    lancer.disabled = true;
    try {
      if (!concepts.length) concepts = (await api("GET", `${base}/concepts`)).concepts;
      dessiner(await api("POST", `${base}/motions`));
      signaler("Production lancée. Les vidéos arrivent une à une.");
    } catch (e) {
      signaler(e.message, true);
      lancer.disabled = false;
    } finally {
      lancer.removeAttribute("aria-busy");
    }
  });

  charger();
  return section;

  async function charger() {
    try {
      if (!concepts.length) concepts = (await api("GET", `${base}/concepts`)).concepts;
      dessiner(await api("GET", `${base}/motions`));
    } catch (e) {
      signaler(e.message, true);
    }
  }

  function dessiner(donnees) {
    document.dispatchEvent(new CustomEvent("cb:motions", { detail: donnees }));
    const parCle = new Map(donnees.motions.map((m) => [`${m.concept}-${m.hook}`, m]));
    const pretes = donnees.motions.filter((m) => m.etat === "pret").length;
    const total = concepts.reduce((n, c) => n + c.hooks.length, 0);
    lancer.textContent = donnees.motions.length ? (donnees.motions.some((m) => m.etat === "echec") ? "Relancer les vidéos en échec" : "Générer les vidéos manquantes") : `Générer les ${total} vidéos`;
    lancer.disabled = donnees.en_cours || (donnees.motions.length === total && pretes === total) || etatMoteur.classList.contains("alerte");
    if (donnees.motions.length) signaler(`Vidéos prêtes : ${pretes} sur ${total}.${donnees.en_cours ? " Production en cours…" : ""}`);
    grille.replaceChildren(
      ...concepts.flatMap((c) =>
        c.hooks.map((k) => {
          const m = parCle.get(`${c.rang}-${k.rang}`);
          return tuile(c, k, m);
        }),
      ),
    );
    clearTimeout(minuteur);
    if (donnees.en_cours && section.isConnected !== false) minuteur = setTimeout(charger, 2500);
  }

  function tuile(c, k, m) {
    const cle = `${c.rang}-${k.rang}`;
    const etat = m?.etat ?? null;
    const titre = h("p", { class: "motion-titre" }, h("span", { class: "motion-rang", texte: `Concept ${c.rang} · Hook ${k.rang}` }), k.texte);
    const statut = h("p", {
      class: `motion-etat${etat === "echec" ? " alerte" : ""}${EN_COURS.includes(etat) ? " en-cours" : ""}`,
      texte: etat
        ? `${LIBELLES[etat]}${etat === "rendu" && m.progres ? ` · ${Math.round(m.progres)} %` : ""}${etat === "pret" && m.essais > 1 ? ` · version ${m.essais}` : ""}`
        : "Pas encore produite",
    });
    let media = null;
    if (etat === "pret" && m.video) {
      let lecteur = lecteurs.get(cle);
      if (!lecteur || lecteur.dataset.src !== m.video) {
        lecteur = h("video", { src: m.video, controls: true, preload: "auto", playsinline: true, class: "motion-video", "aria-label": `Vidéo du hook : ${k.texte}` });
        lecteur.dataset.src = m.video;
        // La vidéo commence par un fondu : la vignette montre plutôt une image du hook, et la lecture repart du début.
        lecteur.addEventListener("loadeddata", () => { if (!lecteur.dataset.lu && lecteur.currentTime === 0) lecteur.currentTime = 1.6; }, { once: true });
        lecteur.addEventListener("play", () => { if (!lecteur.dataset.lu) { lecteur.dataset.lu = "1"; lecteur.currentTime = 0; } }, { once: true });
        lecteurs.set(cle, lecteur);
      }
      media = lecteur;
    } else media = h("div", { class: "motion-vide", "aria-hidden": "true" });
    const detail =
      etat === "echec" ? h("p", { class: "aide", texte: m.message }) :
      etat === "pret" && m.source === "depot" ? h("p", { class: "aide motion-appel", texte: `Vidéo déposée${m.nom_depot ? ` : ${m.nom_depot}` : ""}` }) :
      etat === "pret" && m.scenario ? h("p", { class: "aide motion-appel", texte: `${m.scenario.style === "ugc" ? "Format UGC (sous-titres du créateur) · " : ""}Fin : ${m.scenario.appel}` }) : null;
    // Vidéo faite ailleurs (Veo, montage…) : déposée sur le hook, elle remplace la vidéo actuelle.
    const fichier = h("input", { type: "file", accept: "video/mp4,video/quicktime,.mp4,.mov", class: "masque", "aria-label": `Déposer une vidéo pour le hook : ${k.texte}` });
    const deposer = h("label", { class: "bouton bouton-discret" }, fichier, h("span", { texte: "Déposer une vidéo" }));
    fichier.addEventListener("change", async () => {
      const choisi = fichier.files?.[0];
      fichier.value = "";
      if (!choisi) return;
      if (choisi.size > TAILLE_MAX_VIDEO) return signaler("Cette vidéo dépasse 200 Mo.", true);
      if (etat === "pret" && !confirm("Cette vidéo remplacera celle du hook. Continuer ?")) return;
      deposer.setAttribute("aria-busy", "true");
      signaler(`Dépôt de « ${choisi.name} »…`);
      try {
        const reponse = await fetch(`${base}/motions/${c.rang}/${k.rang}/video?nom=${encodeURIComponent(choisi.name)}`, {
          method: "POST",
          headers: { Accept: "application/json", "X-CB": "1", "Content-Type": "application/octet-stream" },
          body: choisi,
        });
        const donnees = await reponse.json().catch(() => ({}));
        if (!reponse.ok) throw new Error(donnees.erreur ?? "Le dépôt a échoué.");
        lecteurs.delete(cle);
        dessiner(donnees);
        signaler(`Vidéo déposée sur le concept ${c.rang}, hook ${k.rang}.`);
      } catch (e) {
        signaler(e.message, true);
      } finally {
        deposer.removeAttribute("aria-busy");
      }
    });
    let actions = EN_COURS.includes(etat) ? null : h("div", { class: "motion-actions" }, deposer);
    if (etat === "pret" || etat === "echec") {
      const zone = h("textarea", { rows: 2, maxlength: 500, placeholder: "Facultatif : ce qu'il faut changer (rythme, texte, fond…)", "aria-label": `Consigne pour la nouvelle version : ${k.texte}` });
      const bloc = h("div", { class: "motion-consigne", hidden: !consignesOuvertes.has(cle) }, zone);
      const refaire = h("button", {
        type: "button",
        class: "bouton",
        texte: consignesOuvertes.has(cle) ? "Lancer la nouvelle version" : "Nouvelle version",
        async onclick() {
          if (!consignesOuvertes.has(cle)) {
            consignesOuvertes.add(cle);
            bloc.hidden = false;
            refaire.textContent = "Lancer la nouvelle version";
            zone.focus();
            return;
          }
          refaire.setAttribute("aria-busy", "true");
          try {
            const r = await api("POST", `${base}/motions/${c.rang}/${k.rang}`, { consigne: zone.value });
            consignesOuvertes.delete(cle);
            lecteurs.delete(cle);
            dessiner(r);
          } catch (e) {
            signaler(e.message, true);
          } finally {
            refaire.removeAttribute("aria-busy");
          }
        },
      });
      const telecharger = etat === "pret" && m.video ? h("a", { class: "bouton", href: `${m.video}&telecharger=1`, download: "", texte: "Télécharger le MP4" }) : null;
      actions = h("div", { class: "motion-actions" }, bloc, refaire, telecharger, deposer);
    }
    return h("article", { class: "motion", "data-cle": cle }, media, titre, statut, detail, actions);
  }
}
