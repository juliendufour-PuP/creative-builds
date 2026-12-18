// Thème de l'interface : choisi par le créateur, mémorisé sur ce poste (localStorage).
// Chargé dans <head> avant la feuille de style pour poser le thème avant le premier affichage, sans éclair de couleur.
(() => {
  const CLE = "cb-theme";
  const THEMES = [
    ["systeme", "Selon le système", "Clair ou noir comme votre ordinateur"],
    ["clair", "Clair", "Fond blanc, charte PumpUp"],
    ["noir", "Noir", "Fond sombre, charte PumpUp"],
    ["sable", "Sable", "Beige chaud, doux"],
    ["sauge", "Sauge", "Vert tendre, doux"],
    ["lavande", "Lavande", "Mauve pâle, doux"],
    ["ciel", "Ciel", "Bleu léger, doux"],
  ];
  const connu = (t) => THEMES.some(([id]) => id === t);

  const lire = () => {
    try {
      const t = localStorage.getItem(CLE);
      return connu(t) ? t : "systeme";
    } catch {
      return "systeme";
    }
  };
  const appliquer = (t) => {
    if (t === "systeme") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };
  appliquer(lire());

  const el = (balise, attributs = {}, ...enfants) => {
    const e = document.createElement(balise);
    for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v);
    e.append(...enfants);
    return e;
  };

  function construire() {
    const place = document.getElementById("choix-theme");
    if (!place) return;
    const bouton = el("button", { type: "button", class: "bouton-theme", popovertarget: "menu-theme", "aria-haspopup": "true" }, el("span", { class: "pastille-theme", "aria-hidden": "true" }), "Thème");
    const groupe = el("fieldset", { class: "liste-themes" }, el("legend", {}, "Thème de l'interface"));
    const choix = THEMES.map(([id, nom, detail]) => {
      const radio = el("input", { type: "radio", name: "theme", value: id, id: `theme-${id}` });
      radio.checked = id === lire();
      radio.addEventListener("change", () => {
        appliquer(id);
        try {
          if (id === "systeme") localStorage.removeItem(CLE);
          else localStorage.setItem(CLE, id);
        } catch {}
      });
      groupe.append(
        el(
          "label",
          { for: `theme-${id}`, class: "option-theme" },
          radio,
          el("span", { class: `apercu-theme apercu-${id}`, "aria-hidden": "true" }),
          el("span", { class: "nom-theme" }, el("strong", {}, nom), el("span", {}, detail)),
        ),
      );
      return radio;
    });
    const menu = el("div", { id: "menu-theme", class: "menu-theme", popover: "auto" }, groupe);
    place.append(bouton, menu);
    // Un autre onglet a changé de thème : celui-ci suit.
    window.addEventListener("storage", (e) => {
      if (e.key !== CLE) return;
      const t = lire();
      appliquer(t);
      choix.forEach((r) => (r.checked = r.value === t));
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", construire);
  else construire();
})();
