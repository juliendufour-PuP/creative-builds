// Concepts et hooks : demande à Claude, corrections à la main, nouvelle demande d'un concept ou d'un hook, validation.
import { h, api } from "./outils.js";

// append et replaceChildren écriraient « null » : les éléments absents sont retirés.
const poser = (parent, ...enfants) => parent.replaceChildren(...enfants.filter(Boolean));

// options : { lancement, enAttente() (modifications non enregistrées), surMaj(concepts), surEtat() (recharger l'écran) }
export function carteConcepts({ lancement, enAttente, surMaj, surEtat }) {
  const corps = h("div", { class: "corps-concepts" });
  const message = h("p", { class: "message", role: "status" });
  const section = h("section", { class: "carte", id: "partie-concepts" }, h("h2", { texte: "Concepts et hooks" }), corps, message);
  const signaler = (texte, erreur = false) => {
    message.textContent = texte;
    message.classList.toggle("alerte", erreur);
  };
  const base = `/api/lancements/${lancement.id}`;

  if (lancement.etat === "brouillon") brouillon();
  else
    api("GET", `${base}/concepts`)
      .then((r) => {
        surMaj(r.concepts);
        if (lancement.etat === "concepts_proposes") edition(r);
        else lecture(r);
      })
      .catch((e) => signaler(e.message, true));
  return section;

  // --- Avant la proposition ---
  function brouillon() {
    const dispo = h("p", { class: "aide", role: "status", texte: "Vérification de Claude Code sur ce poste…" });
    const proposer = h("button", { type: "button", class: "bouton bouton-principal", texte: "Proposer les concepts et les hooks", disabled: true });
    poser(
      corps,
      h("p", {
        class: "aide",
        texte: "Claude propose 3 concepts, chacun porté par une motivation d'achat, le frein qu'il lève et le bénéfice qu'il promet, puis 3 hooks par concept. Il s'appuie sur la recommandation, la marque et les contraintes ci-dessus. Les réglages du brouillon se figent ensuite ; vous pourrez y revenir tant que les concepts ne sont pas validés.",
      }),
      lancement.manque?.length ? h("p", { class: "manque", texte: `Il manque encore : ${lancement.manque.join(", ").toLowerCase()}.` }) : null,
      h("div", { class: "actions" }, proposer),
      dispo,
    );
    api("GET", "/api/redaction")
      .then((r) => {
        dispo.textContent = r.message;
        dispo.classList.toggle("alerte", !r.ok);
        proposer.disabled = !r.ok;
      })
      .catch(() => {
        dispo.textContent = "L'état de la rédaction n'a pas pu être lu.";
        dispo.classList.add("alerte");
      });
    proposer.addEventListener("click", async () => {
      if (enAttente()) return signaler("Enregistrez d'abord le brouillon : Claude part des réglages enregistrés.", true);
      proposer.setAttribute("aria-busy", "true");
      proposer.textContent = "Claude rédige…";
      signaler("Claude rédige les 3 concepts et les 9 hooks. Comptez une à deux minutes ; gardez cette page ouverte.");
      try {
        await api("POST", `${base}/concepts`);
        sessionStorage.setItem("message-concepts", "Concepts et hooks proposés. Relisez-les, corrigez ce qui doit l'être, puis validez.");
        await surEtat();
      } catch (e) {
        signaler(e.message, true);
        proposer.removeAttribute("aria-busy");
        proposer.textContent = "Proposer les concepts et les hooks";
      }
    });
  }

  // --- Relecture et corrections ---
  function edition(donnees) {
    let occupe = false;
    const boutonsRedaction = () => [...section.querySelectorAll("[data-redaction]")];
    const enRedaction = (actif, bouton) => {
      occupe = actif;
      for (const b of boutonsRedaction()) b.disabled = actif;
      if (bouton) actif ? bouton.setAttribute("aria-busy", "true") : bouton.removeAttribute("aria-busy");
    };

    // Bandeau du nombre de mots interdits, tenu à jour après chaque correction.
    const bandeau = h("p", { class: "depassement", role: "status" });
    const majBandeau = (concepts) => {
      const n = concepts.reduce((t, c) => t + c.interdits.length + c.hooks.reduce((m, k) => m + k.interdits.length, 0), 0);
      bandeau.textContent = n
        ? n > 1
          ? `${n} mots interdits signalés. Corrigez-les ou validez en connaissance de cause.`
          : "1 mot interdit signalé. Corrigez-le ou validez en connaissance de cause."
        : "";
    };

    function dessiner(d) {
      surMaj(d.concepts);
      majBandeau(d.concepts);
      const valider = h("button", { type: "button", class: "bouton bouton-principal", texte: "Valider les concepts et les hooks", "data-redaction": "" });
      const revenir = h("button", { type: "button", class: "bouton bouton-discret", texte: "Revenir au brouillon", "data-redaction": "" });
      valider.addEventListener("click", async () => {
        if (occupe) return;
        enRedaction(true, valider);
        try {
          await api("POST", `${base}/validation`);
          sessionStorage.setItem("message-concepts", "Concepts et hooks validés.");
          await surEtat();
        } catch (e) {
          signaler(e.message, true);
          enRedaction(false, valider);
        }
      });
      revenir.addEventListener("click", async () => {
        if (occupe || !confirm("Les concepts et les hooks proposés seront effacés, et le brouillon redeviendra modifiable. Continuer ?")) return;
        try {
          await api("DELETE", `${base}/concepts`);
          await surEtat();
        } catch (e) {
          signaler(e.message, true);
        }
      });
      poser(
        corps,
        h("p", { class: "aide", texte: "Relisez chaque concept. Corrigez un texte directement (il s'enregistre quand vous quittez le champ), ou redemandez un concept ou un hook précis. Aucune image n'est générée avant la validation." }),
        d.interdits.length ? h("p", { class: "aide", texte: `Mots et sujets interdits surveillés : ${d.interdits.join(", ")}.` }) : null,
        ...d.concepts.map((c) => blocConcept(c)),
        bandeau,
        h("div", { class: "actions" }, valider, revenir),
      );
    }

    async function enregistrer(chemin, corpsRequete, etat) {
      etat.textContent = "Enregistrement…";
      etat.classList.remove("alerte");
      try {
        const r = await api("PATCH", chemin, corpsRequete);
        etat.textContent = "Enregistré";
        surMaj(r.concepts);
        majBandeau(r.concepts);
        return r;
      } catch (e) {
        etat.textContent = Object.values(e.champs ?? {})[0] ?? e.message;
        etat.classList.add("alerte");
        return null;
      }
    }

    async function redemander(chemin, bouton, quoi, corpsRequete) {
      if (occupe) return;
      enRedaction(true, bouton);
      signaler(`Claude rédige ${quoi}…`);
      try {
        const r = await api("POST", chemin, corpsRequete);
        // Les boutons sont redessinés : la rédaction est finie, sinon « Valider » ne répondrait plus.
        enRedaction(false);
        dessiner(r);
        signaler(`${quoi[0].toUpperCase()}${quoi.slice(1)} est remplacé.`);
      } catch (e) {
        signaler(e.message, true);
        enRedaction(false, bouton);
      }
    }

    function blocConcept(c) {
      const etat = h("span", { class: "etat-enregistrement", role: "status" });
      const id = (nom) => `concept-${c.rang}-${nom}`;
      const champ = (nom, libelle, controle) => {
        controle.id = id(nom);
        controle.addEventListener("change", async () => {
          const r = await enregistrer(`${base}/concepts/${c.rang}`, { [nom]: controle.value }, etat);
          if (r) majAlertes(r.concepts[c.rang - 1]);
        });
        return h("div", { class: "champ" }, h("label", { for: id(nom), texte: libelle }), controle);
      };
      const alerteConcept = h("p", { class: "alerte-interdit", role: "status" });
      const alertesHooks = [];
      const majAlertes = (concept) => {
        alerteConcept.textContent = concept.interdits.length ? `Mot interdit : ${concept.interdits.join(", ")}` : "";
        concept.hooks.forEach((k, i) => (alertesHooks[i].textContent = k.interdits.length ? `Mot interdit : ${k.interdits.join(", ")}` : ""));
      };

      const hooks = c.hooks.map((k) => {
        const champHook = h("input", { type: "text", maxlength: 300, valeur: k.texte, id: id(`hook-${k.rang}`) });
        const etatHook = h("span", { class: "etat-enregistrement", role: "status" });
        const alerte = h("p", { class: "alerte-interdit", role: "status" });
        alertesHooks.push(alerte);
        champHook.addEventListener("change", async () => {
          const r = await enregistrer(`${base}/concepts/${c.rang}/hooks/${k.rang}`, { texte: champHook.value }, etatHook);
          if (r) majAlertes(r.concepts[c.rang - 1]);
        });
        const nouveau = h("button", { type: "button", class: "bouton bouton-discret", texte: "Redemander", "data-redaction": "", "aria-label": `Redemander le hook ${k.rang} du concept ${c.rang}` });
        nouveau.addEventListener("click", () => redemander(`${base}/concepts/${c.rang}/hooks/${k.rang}/redemander`, nouveau, `le hook ${k.rang} du concept ${c.rang}`));
        return h(
          "li",
          {},
          h("label", { for: champHook.id, class: "libelle-hook", texte: `Hook ${k.rang}` }),
          h("div", { class: "ligne-hook" }, champHook, nouveau),
          h("p", { class: "aide-hook" }, etatHook),
          alerte,
        );
      });

      // Redemander un concept : une consigne facultative dit à Claude ce qu'on attend (« un concept UGC avec un influenceur »).
      const zoneConsigne = h("textarea", {
        rows: 2,
        maxlength: 500,
        id: id("consigne"),
        placeholder: "Facultatif : par exemple « un concept UGC, un influenceur parle du produit face caméra »",
      });
      const remplacer = h("button", { type: "button", class: "bouton bouton-principal", texte: `Remplacer le concept ${c.rang}`, "data-redaction": "" });
      const annuler = h("button", { type: "button", class: "bouton bouton-discret", texte: "Annuler" });
      const blocConsigne = h(
        "div",
        { class: "consigne-concept", hidden: true },
        h("label", { for: zoneConsigne.id, texte: "Ce que vous attendez du nouveau concept" }),
        zoneConsigne,
        h("p", { class: "aide", texte: "Le concept et ses 3 hooks seront remplacés, corrections comprises." }),
        h("div", { class: "actions" }, remplacer, annuler),
      );
      const nouveauConcept = h("button", { type: "button", class: "bouton", texte: "Redemander ce concept", "data-redaction": "" });
      nouveauConcept.addEventListener("click", () => {
        blocConsigne.hidden = false;
        nouveauConcept.hidden = true;
        zoneConsigne.focus();
      });
      annuler.addEventListener("click", () => {
        blocConsigne.hidden = true;
        nouveauConcept.hidden = false;
      });
      remplacer.addEventListener("click", () =>
        redemander(`${base}/concepts/${c.rang}/redemander`, remplacer, `le concept ${c.rang}`, { consigne: zoneConsigne.value }),
      );

      const bloc = h(
        "div",
        { class: "bloc-concept" },
        h("div", { class: "entete-concept" }, h("h3", { texte: `Concept ${c.rang}` }), etat, nouveauConcept),
        blocConsigne,
        alerteConcept,
        champ("motivation", "Motivation d'achat", h("input", { type: "text", maxlength: 200, valeur: c.motivation })),
        h(
          "div",
          { class: "grille-champs" },
          champ("frein", "Frein levé", h("textarea", { rows: 3, maxlength: 500, valeur: c.frein })),
          champ("benefice", "Bénéfice promis", h("textarea", { rows: 3, maxlength: 500, valeur: c.benefice })),
        ),
        champ("description", "Idée et visuel", h("textarea", { rows: 3, maxlength: 2000, valeur: c.description })),
        h("ol", { class: "hooks", "aria-label": `Hooks du concept ${c.rang}` }, ...hooks),
      );
      majAlertes(c);
      return bloc;
    }

    dessiner(donnees);
    const enAttenteMessage = sessionStorage.getItem("message-concepts");
    if (enAttenteMessage) {
      signaler(enAttenteMessage);
      sessionStorage.removeItem("message-concepts");
    }
  }

  // --- Après la validation ---
  function lecture(donnees) {
    const rouvrir = h("button", { type: "button", class: "bouton", texte: "Modifier les concepts et les hooks" });
    rouvrir.addEventListener("click", async () => {
      if (!confirm("Les concepts et les hooks redeviennent modifiables, puis il faudra les valider de nouveau. Les vidéos d'un concept ou d'un hook que vous changez seront à refaire ; les autres sont gardées. Continuer ?")) return;
      rouvrir.setAttribute("aria-busy", "true");
      try {
        await api("POST", `${base}/reouverture`);
        sessionStorage.setItem("message-concepts", "Concepts et hooks rouverts. Modifiez ce qui doit l'être, puis validez de nouveau.");
        await surEtat();
      } catch (e) {
        signaler(e.message, true);
        rouvrir.removeAttribute("aria-busy");
      }
    });
    poser(
      corps,
      h("p", { class: "aide", texte: "Concepts et hooks validés. Prochaine étape : les vidéos motion design, juste en dessous." }),
      ...donnees.concepts.map((c) =>
        h(
          "div",
          { class: "bloc-concept" },
          h("h3", { texte: `Concept ${c.rang} : ${c.motivation}` }),
          h(
            "dl",
            { class: "fiche-concept" },
            h("dt", { texte: "Frein levé" }),
            h("dd", { texte: c.frein }),
            h("dt", { texte: "Bénéfice promis" }),
            h("dd", { texte: c.benefice }),
            c.description ? h("dt", { texte: "Idée et visuel" }) : null,
            c.description ? h("dd", { texte: c.description }) : null,
          ),
          h("ol", { class: "hooks hooks-lecture" }, ...c.hooks.map((k) => h("li", { texte: k.texte }))),
        ),
      ),
      h("div", { class: "actions" }, rouvrir),
    );
    const enAttenteMessage = sessionStorage.getItem("message-concepts");
    if (enAttenteMessage) {
      signaler(enAttenteMessage);
      sessionStorage.removeItem("message-concepts");
    }
  }
}
