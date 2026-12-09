// Lancements : création, lecture et modification d'un brouillon.
import type { Requeteur } from "./base.ts";
import { CONTRAINTES, LEVIERS, NB_CONCEPTS, NB_HOOKS, NB_VIDEOS_DEFAUT } from "./leviers.ts";
import { calculerGrille, nbCases, type Corrections } from "./grille.ts";
import { ErreurMetier, UUID } from "./erreurs.ts";
import { estimer, PLAFOND_DEFAUT, PLAFOND_MAX, TARIFS } from "./budget.ts";
import { manque } from "./pieces.ts";

export { ErreurMetier };

const COLONNES = "id, client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections, plafond, attente_accord, marque, agence, etat, auteur, cree_le, modifie_le";
const COULEUR = /^#[0-9a-f]{6}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Valeurs = {
  client: string;
  levier: string;
  produit: string;
  objectif: string;
  recommandation: string;
  contraintes: Record<string, string>;
  nb_videos: number;
  corrections: Corrections;
  plafond: number;
  marque: { resume: string; palette: string[] };
};

const texte = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function valider(corps: any): Valeurs {
  const champs: Record<string, string> = {};
  const obligatoire = (cle: string, libelle: string, max: number) => {
    const v = texte(corps?.[cle]);
    if (!v) champs[cle] = `${libelle} est obligatoire.`;
    else if (v.length > max) champs[cle] = `${libelle} dépasse ${max} caractères.`;
    return v;
  };
  const client = obligatoire("client", "Le client", 120);
  const produit = obligatoire("produit", "Le produit", 500);
  const objectif = obligatoire("objectif", "L'objectif de campagne", 500);

  const levier = texte(corps?.levier);
  if (!levier) champs.levier = "Le levier est obligatoire.";
  else if (!LEVIERS[levier]) champs.levier = "Ce levier n'est pas disponible.";

  const recommandation = texte(corps?.recommandation);
  if (recommandation.length > 20000) champs.recommandation = "La recommandation dépasse 20 000 caractères.";

  const contraintes: Record<string, string> = {};
  const recues = corps?.contraintes ?? {};
  if (typeof recues !== "object" || Array.isArray(recues)) champs.contraintes = "Contraintes illisibles.";
  else {
    for (const c of CONTRAINTES) {
      const v = texte(recues[c.cle]);
      if (!v) continue;
      if (v.length > 2000) champs[`contraintes.${c.cle}`] = `${c.libelle} dépasse 2 000 caractères.`;
      else if (c.type === "date" && (!DATE.test(v) || Number.isNaN(Date.parse(v)))) champs[`contraintes.${c.cle}`] = `${c.libelle} : date invalide.`;
      else contraintes[c.cle] = v;
    }
  }

  let nb_videos = NB_VIDEOS_DEFAUT;
  const corrections: Corrections = {};
  const config = LEVIERS[levier];
  if (config) {
    const total = nbCases(config);
    if (corps?.nb_videos !== undefined && corps.nb_videos !== null) nb_videos = corps.nb_videos;
    if (!Number.isInteger(nb_videos) || nb_videos < 0 || nb_videos > total) champs.nb_videos = `Le nombre de vidéos va de 0 à ${total}.`;
    const recuesC = corps?.corrections ?? {};
    if (typeof recuesC !== "object" || Array.isArray(recuesC)) champs.corrections = "Répartition illisible.";
    else {
      const placements = new Set(config.placements.map((p) => p.id));
      for (const [cle, type] of Object.entries(recuesC)) {
        const [concept, hook, placement, ...reste] = cle.split(".");
        const valide =
          reste.length === 0 && placements.has(placement) &&
          /^\d$/.test(concept) && Number(concept) >= 1 && Number(concept) <= NB_CONCEPTS &&
          /^\d$/.test(hook) && Number(hook) >= 1 && Number(hook) <= NB_HOOKS &&
          (type === "video" || type === "statique");
        if (!valide) {
          champs.corrections = "Répartition illisible.";
          break;
        }
        corrections[cle] = type as "video" | "statique";
      }
    }
  }

  const plafond = corps?.plafond ?? PLAFOND_DEFAUT;
  if (typeof plafond !== "number" || !Number.isFinite(plafond) || plafond <= 0 || plafond > PLAFOND_MAX) champs.plafond = `Le plafond va de 1 à ${PLAFOND_MAX} $.`;

  const marque = { resume: "", palette: [] as string[] };
  const recueM = corps?.marque ?? {};
  if (typeof recueM !== "object" || Array.isArray(recueM)) champs.marque = "Marque illisible.";
  else {
    marque.resume = texte(recueM.resume);
    if (marque.resume.length > 5000) champs["marque.resume"] = "Le résumé de marque dépasse 5 000 caractères.";
    const palette = recueM.palette ?? [];
    if (!Array.isArray(palette) || palette.length > 8 || palette.some((c) => typeof c !== "string" || !COULEUR.test(c.toLowerCase()))) {
      champs["marque.palette"] = "La palette compte au plus 8 couleurs, au format #rrggbb.";
    } else marque.palette = palette.map((c: string) => c.toLowerCase());
  }

  if (Object.keys(champs).length) throw new ErreurMetier(400, "Certains champs sont à corriger.", champs);
  return { client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections, plafond, marque };
}

function presenter(ligne: any) {
  const levier = LEVIERS[ligne.levier];
  const grille = levier ? calculerGrille(levier, ligne.nb_videos, ligne.corrections ?? {}) : null;
  return { ...ligne, grille, estimations: grille ? { ...estimer(grille), tarifs: TARIFS } : null };
}

// Ce qui manque encore pour sortir du brouillon : le site et le logo sont exigés.
async function avecManque(base: Requeteur, lancement: any) {
  return { ...lancement, manque: await manque(base, lancement.id) };
}

export async function lister(base: Requeteur) {
  const r = await base.query(
    "SELECT id, client, levier, produit, etat, auteur, agence, nb_videos, cree_le, modifie_le FROM creative.lancements ORDER BY modifie_le DESC LIMIT 500",
  );
  return r.rows;
}

export async function lire(base: Requeteur, id: string) {
  if (!UUID.test(id)) throw new ErreurMetier(404, "Lancement introuvable");
  const r = await base.query(`SELECT ${COLONNES} FROM creative.lancements WHERE id = $1`, [id]);
  if (!r.rows.length) throw new ErreurMetier(404, "Lancement introuvable");
  return avecManque(base, presenter(r.rows[0]));
}

export async function creer(base: Requeteur, auteur: string, corps: any) {
  const v = valider(corps);
  const r = await base.query(
    `INSERT INTO creative.lancements (client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections, auteur, plafond, marque)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, $10, $11::jsonb) RETURNING ${COLONNES}`,
    [v.client, v.levier, v.produit, v.objectif, v.recommandation, JSON.stringify(v.contraintes), v.nb_videos, JSON.stringify(v.corrections), auteur, v.plafond, JSON.stringify(v.marque)],
  );
  return avecManque(base, presenter(r.rows[0]));
}

// Modification partielle : les champs absents gardent leur valeur. Changer le nombre de vidéos sans
// renvoyer de corrections efface les corrections à la main.
export async function modifier(base: Requeteur, id: string, corps: any) {
  const actuel = await lire(base, id);
  if (actuel.etat !== "brouillon") throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses réglages ne se modifient plus.");
  const fusion: any = {};
  for (const cle of ["client", "levier", "produit", "objectif", "recommandation", "contraintes", "nb_videos", "corrections", "plafond"]) {
    fusion[cle] = corps?.[cle] !== undefined ? corps[cle] : actuel[cle];
  }
  const repartitionChangee = (corps?.nb_videos !== undefined && corps.nb_videos !== actuel.nb_videos) || (corps?.levier !== undefined && corps.levier !== actuel.levier);
  if (repartitionChangee && corps?.corrections === undefined) fusion.corrections = {};
  // La marque se corrige champ par champ ; le reste de ce qui a été lu sur le site (source, date) est gardé.
  fusion.marque = { resume: actuel.marque?.resume ?? "", palette: actuel.marque?.palette ?? [], ...(typeof corps?.marque === "object" && corps.marque ? corps.marque : {}) };
  const v = valider(fusion);
  const marque = { ...(actuel.marque ?? {}), ...v.marque };
  const r = await base.query(
    `UPDATE creative.lancements SET client = $2, levier = $3, produit = $4, objectif = $5, recommandation = $6,
       contraintes = $7::jsonb, nb_videos = $8, corrections = $9::jsonb, plafond = $10, marque = $11::jsonb, modifie_le = now()
     WHERE id = $1 AND etat = 'brouillon' RETURNING ${COLONNES}`,
    [id, v.client, v.levier, v.produit, v.objectif, v.recommandation, JSON.stringify(v.contraintes), v.nb_videos, JSON.stringify(v.corrections), v.plafond, JSON.stringify(marque)],
  );
  if (!r.rows.length) throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses réglages ne se modifient plus.");
  return avecManque(base, presenter(r.rows[0]));
}

// Enregistre ce qui a été lu sur le site (ou l'échec de la lecture), sans toucher au reste du lancement.
export async function enregistrerMarque(base: Requeteur, id: string, marque: Record<string, unknown>) {
  const r = await base.query(
    `UPDATE creative.lancements SET marque = $2::jsonb, modifie_le = now() WHERE id = $1 AND etat = 'brouillon' RETURNING ${COLONNES}`,
    [id, JSON.stringify(marque)],
  );
  if (!r.rows.length) throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses réglages ne se modifient plus.");
  return avecManque(base, presenter(r.rows[0]));
}
