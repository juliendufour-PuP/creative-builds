// Lancements : création, lecture et modification d'un brouillon.
import type { Requeteur } from "./base.ts";
import { CONTRAINTES, LEVIERS, NB_CONCEPTS, NB_HOOKS, NB_VIDEOS_DEFAUT } from "./leviers.ts";
import { calculerGrille, nbCases, type Corrections } from "./grille.ts";

export class ErreurMetier extends Error {
  code: number;
  champs?: Record<string, string>;
  constructor(code: number, message: string, champs?: Record<string, string>) {
    super(message);
    this.code = code;
    this.champs = champs;
  }
}

const COLONNES = "id, client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections, agence, etat, auteur, cree_le, modifie_le";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

  if (Object.keys(champs).length) throw new ErreurMetier(400, "Certains champs sont à corriger.", champs);
  return { client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections };
}

function presenter(ligne: any) {
  const levier = LEVIERS[ligne.levier];
  return { ...ligne, grille: levier ? calculerGrille(levier, ligne.nb_videos, ligne.corrections ?? {}) : null };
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
  return presenter(r.rows[0]);
}

export async function creer(base: Requeteur, auteur: string, corps: any) {
  const v = valider(corps);
  const r = await base.query(
    `INSERT INTO creative.lancements (client, levier, produit, objectif, recommandation, contraintes, nb_videos, corrections, auteur)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9) RETURNING ${COLONNES}`,
    [v.client, v.levier, v.produit, v.objectif, v.recommandation, JSON.stringify(v.contraintes), v.nb_videos, JSON.stringify(v.corrections), auteur],
  );
  return presenter(r.rows[0]);
}

// Modification partielle : les champs absents gardent leur valeur. Changer le nombre de vidéos sans
// renvoyer de corrections efface les corrections à la main.
export async function modifier(base: Requeteur, id: string, corps: any) {
  const actuel = await lire(base, id);
  if (actuel.etat !== "brouillon") throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses réglages ne se modifient plus.");
  const fusion: any = {};
  for (const cle of ["client", "levier", "produit", "objectif", "recommandation", "contraintes", "nb_videos", "corrections"]) {
    fusion[cle] = corps?.[cle] !== undefined ? corps[cle] : actuel[cle];
  }
  const repartitionChangee = (corps?.nb_videos !== undefined && corps.nb_videos !== actuel.nb_videos) || (corps?.levier !== undefined && corps.levier !== actuel.levier);
  if (repartitionChangee && corps?.corrections === undefined) fusion.corrections = {};
  const v = valider(fusion);
  const r = await base.query(
    `UPDATE creative.lancements SET client = $2, levier = $3, produit = $4, objectif = $5, recommandation = $6,
       contraintes = $7::jsonb, nb_videos = $8, corrections = $9::jsonb, modifie_le = now()
     WHERE id = $1 AND etat = 'brouillon' RETURNING ${COLONNES}`,
    [id, v.client, v.levier, v.produit, v.objectif, v.recommandation, JSON.stringify(v.contraintes), v.nb_videos, JSON.stringify(v.corrections)],
  );
  if (!r.rows.length) throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses réglages ne se modifient plus.");
  return presenter(r.rows[0]);
}
