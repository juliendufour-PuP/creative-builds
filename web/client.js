// Éléments du client (site, logo, charte, contenus, réseaux sociaux, captures) et marque lue sur le site.
import { h, api, deposer, dateLisible } from "./outils.js";

const poids = (octets) => (octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} ko` : `${(octets / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`);

export function carteElements({ lancement, reglages, modifiable, surSite }) {
  const corps = h("div", { class: "blocs-pieces" });
  const manque = h("p", { class: "manque", role: "status" });
  const message = h("p", { class: "message", role: "status" });
  const section = h(
    "section",
    { class: "carte" },
    h("h2", { texte: "Éléments du client" }),
    h("p", { class: "aide", texte: `Le site et le logo sont obligatoires. Fichiers acceptés : ${reglages.formats_acceptes}, 20 Mo au plus.` }),
    manque,
    corps,
    message,
  );
  if (!lancement) {
    corps.append(h("p", { texte: "Enregistrez d'abord le brouillon : vous pourrez ensuite ajouter le site, le logo et les autres éléments du client." }));
    return section;
  }

  const base = `/api/lancements/${lancement.id}/pieces`;
  let pieces = [];
  const signaler = (texte, erreur = false) => {
    message.textContent = texte;
    message.classList.toggle("alerte", erreur);
  };

  async function charger() {
    const r = await api("GET", base);
    pieces = r.pieces;
    manque.textContent = r.manque.length ? `Il manque encore : ${r.manque.join(", ").toLowerCase()}.` : "";
    corps.replaceChildren(...reglages.pieces.map(bloc));
  }

  function ligne(piece) {
    const lien = piece.url
      ? h("a", { href: piece.url, target: "_blank", rel: "noopener noreferrer", texte: piece.url })
      : h("a", { href: `/fichiers/${piece.id}`, target: "_blank", rel: "noopener", texte: piece.nom });
    const retirer = h("button", {
      type: "button",
      class: "bouton bouton-discret",
      texte: "Retirer",
      "aria-label": `Retirer ${piece.url ?? piece.nom}`,
      async onclick() {
        try {
          await api("DELETE", `/api/pieces/${piece.id}`);
          signaler("Élément retiré.");
          await charger();
        } catch (e) {
          signaler(e.message, true);
        }
      },
    });
    return h(
      "li",
      {},
      piece.mime?.startsWith("image/") ? h("img", { src: `/fichiers/${piece.id}`, alt: "", class: "vignette", loading: "lazy" }) : null,
      h("span", { class: "nom-piece" }, lien, piece.taille ? h("span", { class: "aide", texte: ` ${poids(piece.taille)}` }) : null),
      modifiable ? retirer : null,
    );
  }

  function bloc(regle) {
    const siennes = pieces.filter((p) => p.type === regle.type);
    const ajouts = [];
    if (modifiable && regle.lien) {
      const adresse = h("input", { type: "url", placeholder: "https://", "aria-label": `${regle.libelle} : adresse` });
      const ajouter = async () => {
        if (!adresse.value.trim()) return adresse.focus();
        try {
          await api("POST", base, { type: regle.type, url: adresse.value });
          signaler(`${regle.libelle} enregistré.`);
          await charger();
          if (regle.type === "site") surSite?.();
        } catch (e) {
          signaler(e.champs?.url ?? e.message, true);
          adresse.focus();
        }
      };
      adresse.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        ajouter();
      });
      ajouts.push(h("div", { class: "ajout-lien" }, adresse, h("button", { type: "button", class: "bouton", texte: regle.unique && siennes.length ? "Remplacer" : "Ajouter", onclick: ajouter })));
    }
    if (modifiable && regle.fichier) {
      const fichier = h("input", {
        type: "file",
        accept: ".png,.jpg,.jpeg,.gif,.webp,.svg,.pdf",
        multiple: !regle.unique,
        "aria-label": `${regle.libelle} : ${regle.unique && siennes.length ? "remplacer le fichier" : "déposer un fichier"}`,
      });
      const envoyer = async (choisis) => {
        if (!choisis.length) return;
        signaler("Dépôt en cours…");
        const refuses = [];
        for (const f of choisis) {
          if (f.size > reglages.taille_max_fichier) {
            refuses.push(`${f.name} : ce fichier dépasse 20 Mo.`);
            continue;
          }
          try {
            await deposer(`${base}?type=${encodeURIComponent(regle.type)}&nom=${encodeURIComponent(f.name)}`, f);
          } catch (e) {
            refuses.push(`${f.name} : ${e.message}`);
          }
        }
        await charger();
        const deposes = choisis.length - refuses.length;
        signaler(refuses.length ? refuses.join(" ") : `${deposes} ${deposes > 1 ? "fichiers déposés" : "fichier déposé"}.`, refuses.length > 0);
      };
      fichier.addEventListener("change", () => envoyer([...fichier.files]));
      const invite = regle.unique ? (siennes.length ? "Remplacer le fichier" : "Choisir un fichier") : "Choisir des fichiers";
      const depot = h("label", { class: "depot" }, fichier, h("span", { class: "bouton", texte: invite }), h("span", { class: "aide", texte: regle.unique ? "ou glissez-le ici" : "ou glissez-les ici" }));
      depot.addEventListener("dragover", (e) => {
        e.preventDefault();
        depot.classList.add("depot-survol");
      });
      depot.addEventListener("dragleave", () => depot.classList.remove("depot-survol"));
      depot.addEventListener("drop", (e) => {
        e.preventDefault();
        depot.classList.remove("depot-survol");
        const glisses = [...(e.dataTransfer?.files ?? [])];
        envoyer(regle.unique ? glisses.slice(0, 1) : glisses);
      });
      ajouts.push(depot);
    }
    return h(
      "div",
      { class: "bloc-pieces" },
      h("h3", {}, regle.libelle, regle.obligatoire ? h("span", { class: "requis", texte: " (obligatoire)" }) : null),
      siennes.length ? h("ul", { class: "pieces" }, ...siennes.map(ligne)) : modifiable ? null : h("p", { class: "aide", texte: "Aucun élément." }),
      ...ajouts,
    );
  }

  charger().catch((e) => signaler(e.message, true));
  return section;
}

const PALETTE_MAX = 8;

export function carteMarque({ lancement, modifiable }) {
  let palette = [...(lancement?.marque?.palette ?? [])];
  const resume = h("textarea", { rows: 7, maxlength: 5000, id: "champ-marque-resume", valeur: lancement?.marque?.resume ?? "", disabled: !modifiable });
  const zonePalette = h("div", { class: "palette" });
  const etat = h("p", { class: "message", role: "status" });
  const signaler = (texte, erreur = false) => {
    etat.textContent = texte;
    etat.classList.toggle("alerte", erreur);
  };

  function dessinerPalette() {
    const couleurs = palette.map((couleur, i) => {
      const choix = h("input", { type: "color", valeur: couleur, "aria-label": `Couleur ${i + 1}`, disabled: !modifiable });
      const code = h("span", { class: "code-couleur", texte: couleur });
      choix.addEventListener("input", () => {
        palette[i] = choix.value.toLowerCase();
        code.textContent = palette[i];
      });
      return h(
        "span",
        { class: "couleur" },
        choix,
        code,
        modifiable
          ? h("button", {
              type: "button",
              class: "bouton bouton-discret",
              texte: "Retirer",
              "aria-label": `Retirer la couleur ${couleur}`,
              onclick() {
                palette.splice(i, 1);
                dessinerPalette();
                zonePalette.dispatchEvent(new Event("input", { bubbles: true }));
              },
            })
          : null,
      );
    });
    const ajouter =
      modifiable && palette.length < PALETTE_MAX
        ? h("button", {
            type: "button",
            class: "bouton",
            texte: "Ajouter une couleur",
            onclick() {
              palette.push("#203b32");
              dessinerPalette();
              zonePalette.dispatchEvent(new Event("input", { bubbles: true }));
              zonePalette.querySelectorAll('input[type="color"]')[palette.length - 1]?.focus();
            },
          })
        : null;
    zonePalette.replaceChildren(...[...couleurs, !palette.length && !modifiable ? h("p", { class: "aide", texte: "Aucune couleur." }) : null, ajouter].filter(Boolean));
  }

  const lire = h("button", { type: "button", class: "bouton", texte: lancement?.marque?.lu_le ? "Relire le site" : "Lire le site" });
  async function lireSite() {
    if (!lancement) return;
    lire.setAttribute("aria-busy", "true");
    signaler("Lecture du site en cours…");
    try {
      const r = await api("POST", `/api/lancements/${lancement.id}/lecture`);
      if (r.lu) {
        resume.value = r.lancement.marque.resume;
        palette = [...r.lancement.marque.palette];
        dessinerPalette();
        lire.textContent = "Relire le site";
        signaler(
          r.lancement.marque.charte && r.lancement.marque.palette_site.join() !== palette.join()
            ? "Site lu. La palette que vous avez saisie d'après la charte est conservée."
            : `Site lu : résumé et ${palette.length} ${palette.length > 1 ? "couleurs proposés" : "couleur proposés"}. Relisez et corrigez avant d'enregistrer.`,
        );
      } else signaler(r.message, true);
    } catch (e) {
      signaler(e.message, true);
    } finally {
      lire.removeAttribute("aria-busy");
    }
  }
  lire.addEventListener("click", lireSite);

  const marque = lancement?.marque ?? {};
  if (marque.erreur) signaler(`${marque.erreur} Saisissez le résumé et la palette à la main.`, true);
  else if (marque.lu_le) signaler(`Site lu le ${dateLisible(marque.lu_le)}.`);
  dessinerPalette();

  const element = h(
    "section",
    { class: "carte" },
    h("h2", { texte: "Marque" }),
    h("p", { class: "aide", texte: "Le résumé et la palette servent de base aux concepts et aux visuels. L'outil les propose à partir du site, vous les corrigez. Si une charte est fournie, reprenez ses couleurs ici : elles priment sur celles du site." }),
    lancement && modifiable ? h("div", { class: "actions actions-marque" }, lire, etat) : etat,
    h("div", { class: "champ" }, h("label", { for: "champ-marque-resume", texte: "Résumé de marque" }), resume),
    h("div", { class: "champ" }, h("p", { class: "libelle", texte: "Palette" }), zonePalette),
  );
  return {
    element,
    valeur: () => ({ resume: resume.value, palette }),
    // Lecture automatique à l'ajout du site, sans écraser un résumé déjà saisi.
    lireSiVide: () => (resume.value.trim() ? null : lireSite()),
  };
}
