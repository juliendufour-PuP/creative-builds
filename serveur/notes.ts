// Notes du tableau blanc : post-it libres d'un lancement (texte, position, couleur).
import type { Requeteur } from "./base.ts";
import { ErreurMetier } from "./erreurs.ts";
import * as lancements from "./lancements.ts";

export const COULEURS = ["citron", "menthe", "rose", "ciel"] as const;
export const MAX_TEXTE = 1000;
export const MAX_NOTES = 200;
const LIMITE_POSITION = 20000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLONNES = "id, texte, x, y, couleur, auteur, cree_le, modifie_le";

type Champs = { texte?: string; x?: number; y?: number; couleur?: string };

// Contrôle les champs envoyés ; seuls ceux présents sont gardés (modification partielle).
export function lireChamps(corps: any, complet: boolean): Champs {
  if (!corps || typeof corps !== "object") throw new ErreurMetier(400, "Note illisible");
  const champs: Champs = {};
  const erreurs: Record<string, string> = {};
  if (corps.texte !== undefined) {
    if (typeof corps.texte !== "string") erreurs.texte = "Texte attendu";
    else if (corps.texte.length > MAX_TEXTE) erreurs.texte = `${MAX_TEXTE} caractères au plus`;
    else champs.texte = corps.texte;
  }
  for (const axe of ["x", "y"] as const) {
    const v = corps[axe];
    if (v === undefined) {
      if (complet) erreurs[axe] = "Position attendue";
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > LIMITE_POSITION) erreurs[axe] = "Position hors du tableau";
    else champs[axe] = Math.round(v);
  }
  if (corps.couleur !== undefined) {
    if (!COULEURS.includes(corps.couleur)) erreurs.couleur = "Couleur inconnue";
    else champs.couleur = corps.couleur;
  }
  if (Object.keys(erreurs).length) throw new ErreurMetier(400, "Note à corriger", erreurs);
  return champs;
}

const idNote = (noteId: string) => {
  if (!UUID.test(noteId)) throw new ErreurMetier(404, "Note introuvable");
  return noteId;
};

export async function lister(base: Requeteur, id: string) {
  await lancements.lire(base, id);
  const r = await base.query(`SELECT ${COLONNES} FROM creative.notes WHERE lancement = $1 ORDER BY cree_le, id`, [id]);
  return r.rows;
}

export async function creer(base: Requeteur, id: string, auteur: string, corps: unknown) {
  await lancements.lire(base, id);
  const c = lireChamps(corps, true);
  // La limite est vérifiée dans la même requête que l'ajout.
  const r = await base.query(
    `INSERT INTO creative.notes (lancement, texte, x, y, couleur, auteur)
     SELECT $1, $2, $3, $4, $5, $6
     WHERE (SELECT count(*) FROM creative.notes WHERE lancement = $1) < $7
     RETURNING ${COLONNES}`,
    [id, c.texte ?? "", c.x, c.y, c.couleur ?? "citron", auteur, MAX_NOTES],
  );
  if (!r.rows.length) throw new ErreurMetier(409, `Ce tableau compte déjà ${MAX_NOTES} notes. Supprimez-en avant d'en ajouter.`);
  return r.rows[0];
}

export async function modifier(base: Requeteur, id: string, noteId: string, corps: unknown) {
  const c = lireChamps(corps, false);
  const cles = Object.keys(c) as (keyof Champs)[];
  if (!cles.length) throw new ErreurMetier(400, "Rien à modifier");
  const r = await base.query(
    `UPDATE creative.notes SET ${cles.map((k, i) => `${k} = $${i + 3}`).join(", ")}, modifie_le = now()
     WHERE lancement = $1 AND id = $2 RETURNING ${COLONNES}`,
    [id, idNote(noteId), ...cles.map((k) => c[k])],
  );
  if (!r.rows.length) throw new ErreurMetier(404, "Note introuvable");
  return r.rows[0];
}

export async function supprimer(base: Requeteur, id: string, noteId: string) {
  const r = await base.query("DELETE FROM creative.notes WHERE lancement = $1 AND id = $2", [id, idNote(noteId)]);
  if (!r.rowCount) throw new ErreurMetier(404, "Note introuvable");
}

// Import d'un lancement : les notes lisibles sont recréées, les autres ignorées.
export async function recreer(base: Requeteur, id: string, auteur: string, liste: unknown) {
  if (!Array.isArray(liste)) return;
  for (const n of liste.slice(0, MAX_NOTES)) {
    try {
      const c = lireChamps(n, true);
      await base.query("INSERT INTO creative.notes (lancement, texte, x, y, couleur, auteur) VALUES ($1, $2, $3, $4, $5, $6)", [
        id,
        c.texte ?? "",
        c.x,
        c.y,
        c.couleur ?? "citron",
        typeof (n as any)?.auteur === "string" ? (n as any).auteur.slice(0, 200) : auteur,
      ]);
    } catch (e) {
      if (!(e instanceof ErreurMetier)) throw e;
    }
  }
}
