// Petits outils de l'interface : création d'éléments et appels à l'API.
const SVG = "http://www.w3.org/2000/svg";

function remplir(element, attributs, enfants) {
  for (const [cle, valeur] of Object.entries(attributs ?? {})) {
    if (valeur === false || valeur === null || valeur === undefined) continue;
    if (cle.startsWith("on")) element.addEventListener(cle.slice(2), valeur);
    else if (cle === "texte") element.textContent = valeur;
    else if (cle === "valeur") element.value = valeur;
    else element.setAttribute(cle, valeur === true ? "" : valeur);
  }
  for (const enfant of enfants.flat()) {
    if (enfant === null || enfant === undefined || enfant === false) continue;
    element.append(enfant);
  }
  return element;
}

export const h = (balise, attributs, ...enfants) => remplir(document.createElement(balise), attributs, enfants);
export const s = (balise, attributs, ...enfants) => remplir(document.createElementNS(SVG, balise), attributs, enfants);

export async function api(methode, chemin, corps) {
  const reponse = await fetch(chemin, {
    method: methode,
    headers: { Accept: "application/json", "X-CB": "1", ...(corps === undefined ? {} : { "Content-Type": "application/json" }) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    const erreur = new Error(donnees.erreur ?? "Le serveur ne répond pas.");
    erreur.code = reponse.status;
    erreur.champs = donnees.champs ?? {};
    throw erreur;
  }
  return donnees;
}

// Dépôt d'un fichier tel quel : le serveur reconnaît le format à son contenu.
export async function deposer(chemin, fichier) {
  const reponse = await fetch(chemin, { method: "POST", headers: { Accept: "application/json", "X-CB": "1", "Content-Type": "application/octet-stream" }, body: fichier });
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) {
    const erreur = new Error(donnees.erreur ?? (reponse.status === 413 ? "Ce fichier dépasse 20 Mo." : "Le dépôt a échoué."));
    erreur.code = reponse.status;
    throw erreur;
  }
  return donnees;
}

export const dollars = (n) => `${Number(n).toFixed(2).replace(".", ",")} $`;

const formatDate = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const dateLisible = (iso) => (iso ? formatDate.format(new Date(iso)) : "");

export const ETATS = {
  brouillon: "Brouillon",
  concepts_proposes: "Concepts et hooks proposés",
  concepts_valides: "Concepts et hooks validés",
  references_proposees: "Images de référence proposées",
  references_validees: "Images de référence validées",
  declinaison: "Déclinaison en cours",
  relecture: "Relecture",
  valise_prete: "Valise prête",
  attente_accord: "En attente d'accord",
};
