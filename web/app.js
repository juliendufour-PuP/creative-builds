// Accueil : affiche le compte connecté et signale une base injoignable.
const compte = document.getElementById("compte");
const etat = document.getElementById("etat");

async function lire(chemin) {
  const reponse = await fetch(chemin, { headers: { Accept: "application/json" } });
  return { ok: reponse.ok, corps: await reponse.json().catch(() => ({})) };
}

try {
  const moi = await lire("/api/moi");
  if (moi.ok) compte.textContent = moi.corps.acces === "local" ? `Poste local (${moi.corps.email})` : moi.corps.email;
  const sante = await lire("/api/sante");
  if (!sante.ok) etat.textContent = "La base de données ne répond pas. Les lancements ne peuvent pas être chargés.";
} catch {
  etat.textContent = "Le serveur ne répond pas. Rechargez la page.";
}
