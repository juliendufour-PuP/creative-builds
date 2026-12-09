// Budget d'un lancement : estimation, cumul des générations, blocage au plafond, accord pour continuer.
import type { Requeteur } from "./base.ts";
import { ErreurMetier, UUID } from "./erreurs.ts";

// Tarifs unitaires en dollars. Réglages, pas du code métier : à mesurer sur une première valise réelle.
export const TARIFS = {
  image: 0.18,
  video: 2.48,
  source: "Estimations affichées par FLORA le 08/12/2026 (Nano Banana Pro ; Seedance 2.5, 5 s en 720p). Non mesurées.",
};
export const PLAFOND_DEFAUT = 75;
export const PLAFOND_MAX = 10000;
export const NB_REFERENCES = 9;

const arrondir = (n: number) => Math.round(n * 10000) / 10000;

// Coût estimé de chaque étape payante, avant qu'elle soit lancée.
export function estimer(grille: { videos: number; statiques: number }, tarifs = TARIFS) {
  const references = arrondir(NB_REFERENCES * tarifs.image);
  const statiques = arrondir(grille.statiques * tarifs.image);
  const videos = arrondir(grille.videos * tarifs.video);
  return { references, statiques, videos, total: arrondir(references + statiques + videos) };
}

// Une génération en échec ne compte pas ; une génération en cours compte pour son estimation.
const DEPENSE = "COALESCE(SUM(COALESCE(cout_reel, cout_estime)) FILTER (WHERE etat <> 'echec'), 0)";

export async function etatBudget(base: Requeteur, lancement: string) {
  if (!UUID.test(lancement)) throw new ErreurMetier(404, "Lancement introuvable");
  const r = await base.query(
    `SELECT l.plafond, l.attente_accord, (SELECT ${DEPENSE} FROM creative.generations g WHERE g.lancement = l.id) AS depense
     FROM creative.lancements l WHERE l.id = $1`,
    [lancement],
  );
  if (!r.rows.length) throw new ErreurMetier(404, "Lancement introuvable");
  const { plafond, attente_accord } = r.rows[0];
  const depense = arrondir(Number(r.rows[0].depense));
  return { plafond: Number(plafond), depense, reste: arrondir(Number(plafond) - depense), attente_accord };
}

export type Demande = { lancement: string; objet: string; fournisseur: string; modele: string; cout_estime: number; cle: string };

// Réserve le coût d'une génération avant de la lancer. Refuse si le plafond serait dépassé :
// le lancement passe alors en attente d'accord. Une même clé ne réserve qu'une fois.
export async function reserver(base: Requeteur, d: Demande) {
  const deja = await base.query("SELECT * FROM creative.generations WHERE cle_idempotence = $1", [d.cle]);
  if (deja.rows.length) return { generation: deja.rows[0], deja: true };
  const r = await base.query(
    `INSERT INTO creative.generations (lancement, objet, fournisseur, modele, cout_estime, cle_idempotence)
     SELECT l.id, $2, $3, $4, $5, $6 FROM creative.lancements l
     WHERE l.id = $1 AND l.attente_accord = false
       AND (SELECT ${DEPENSE} FROM creative.generations g WHERE g.lancement = l.id) + $5 <= l.plafond
     ON CONFLICT (cle_idempotence) DO NOTHING
     RETURNING *`,
    [d.lancement, d.objet, d.fournisseur, d.modele, d.cout_estime, d.cle],
  );
  if (r.rows.length) return { generation: r.rows[0], deja: false };
  const concurrente = await base.query("SELECT * FROM creative.generations WHERE cle_idempotence = $1", [d.cle]);
  if (concurrente.rows.length) return { generation: concurrente.rows[0], deja: true };
  const marque = await base.query("UPDATE creative.lancements SET attente_accord = true WHERE id = $1 RETURNING id", [d.lancement]);
  if (!marque.rows.length) throw new ErreurMetier(404, "Lancement introuvable");
  throw new ErreurMetier(402, "Plafond de dépense atteint : la génération attend votre accord.");
}

export async function solder(base: Requeteur, cle: string, resultat: { etat: "faite" | "echec"; cout_reel?: number }) {
  const r = await base.query(
    `UPDATE creative.generations SET etat = $2, cout_reel = $3, terminee_le = now()
     WHERE cle_idempotence = $1 AND etat = 'en_cours' RETURNING *`,
    [cle, resultat.etat, resultat.etat === "faite" ? (resultat.cout_reel ?? null) : null],
  );
  return r.rows[0] ?? null;
}

// Accord explicite : relève le plafond et rouvre les générations. Tracé (qui, quand, de combien à combien).
export async function accorder(base: Requeteur, lancement: string, par: string, corps: any) {
  const actuel = await etatBudget(base, lancement);
  const plafond = corps?.plafond;
  if (typeof plafond !== "number" || !Number.isFinite(plafond) || plafond <= 0 || plafond > PLAFOND_MAX) {
    throw new ErreurMetier(400, "Certains champs sont à corriger.", { plafond: `Le plafond va de 1 à ${PLAFOND_MAX} $.` });
  }
  if (plafond <= actuel.depense) {
    throw new ErreurMetier(400, "Certains champs sont à corriger.", { plafond: `Le plafond doit dépasser la dépense déjà faite (${actuel.depense} $).` });
  }
  await base.query("INSERT INTO creative.accords (lancement, par, ancien_plafond, nouveau_plafond) VALUES ($1, $2, $3, $4)", [lancement, par, actuel.plafond, plafond]);
  await base.query("UPDATE creative.lancements SET plafond = $2, attente_accord = false, modifie_le = now() WHERE id = $1", [lancement, plafond]);
  return etatBudget(base, lancement);
}

export async function accords(base: Requeteur, lancement: string) {
  const r = await base.query("SELECT par, ancien_plafond, nouveau_plafond, accorde_le FROM creative.accords WHERE lancement = $1 ORDER BY accorde_le", [lancement]);
  return r.rows;
}
