// Barre de navigation « projecteur » : un faisceau de lumière éclaire l'onglet de la page en cours
// et glisse vers l'onglet survolé ou atteint au clavier, puis revient sur la page en cours.
const ROUTES = { "/nouveau": "nouveau", "/referentiel": "referentiel" };

export function navigationProjecteur() {
  const nav = document.querySelector(".nav-projecteur");
  if (!nav) return;
  const projecteur = nav.querySelector(".projecteur");
  const liens = [...nav.querySelectorAll("a[data-route]")];
  const actif = () => liens.find((l) => l.getAttribute("aria-current") === "page");

  const placer = (lien) => {
    liens.forEach((l) => l.classList.toggle("eclaire", l === lien));
    if (!lien) return projecteur.style.setProperty("--o", "0");
    projecteur.style.setProperty("--x", `${lien.offsetLeft}px`);
    projecteur.style.setProperty("--l", `${lien.offsetWidth}px`);
    projecteur.style.setProperty("--o", "1");
  };
  const marquer = () => {
    const route = location.hash.replace(/^#/, "") || "/";
    const cle = ROUTES[route] ?? (route === "/" || route.startsWith("/lancement/") ? "liste" : null);
    for (const l of liens) {
      if (l.dataset.route === cle) l.setAttribute("aria-current", "page");
      else l.removeAttribute("aria-current");
    }
    placer(actif());
  };

  for (const l of liens) {
    l.addEventListener("pointerenter", () => placer(l));
    l.addEventListener("focus", () => placer(l));
  }
  nav.addEventListener("pointerleave", () => placer(actif()));
  nav.addEventListener("focusout", (e) => {
    if (!nav.contains(e.relatedTarget)) placer(actif());
  });
  window.addEventListener("hashchange", marquer);
  window.addEventListener("resize", () => placer(actif()));

  // Première position sans glissement, puis animation pour la suite.
  projecteur.classList.add("sans-transition");
  marquer();
  requestAnimationFrame(() => requestAnimationFrame(() => projecteur.classList.remove("sans-transition")));
  document.fonts?.ready.then(() => placer(actif()));
}
