// Pièces du client : site, logo, charte, contenus existants, réseaux sociaux, captures.
// Un lien ou un fichier par pièce. Les fichiers sont rangés par lancement dans le dossier des fichiers.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Requeteur } from "./base.ts";
import { ErreurMetier, UUID } from "./erreurs.ts";

export const TAILLE_MAX_FICHIER = 20 * 1024 * 1024;

type Regle = { libelle: string; lien: boolean; fichier: boolean; unique: boolean; obligatoire: boolean };

export const TYPES_PIECES: Record<string, Regle> = {
  site: { libelle: "Site", lien: true, fichier: false, unique: true, obligatoire: true },
  logo: { libelle: "Logo", lien: false, fichier: true, unique: true, obligatoire: true },
  charte: { libelle: "Charte graphique", lien: false, fichier: true, unique: true, obligatoire: false },
  contenu: { libelle: "Contenu existant", lien: true, fichier: true, unique: false, obligatoire: false },
  reseau_social: { libelle: "Réseau social", lien: true, fichier: false, unique: false, obligatoire: false },
  capture: { libelle: "Capture de publication", lien: false, fichier: true, unique: false, obligatoire: false },
};

// Formats acceptés, reconnus à leurs premiers octets et non à ce que le navigateur annonce.
const FORMATS: { mime: string; extension: string; reconnu: (o: Buffer) => boolean }[] = [
  { mime: "image/png", extension: ".png", reconnu: (o) => o.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", extension: ".jpg", reconnu: (o) => o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff },
  { mime: "image/gif", extension: ".gif", reconnu: (o) => ["GIF87a", "GIF89a"].includes(o.subarray(0, 6).toString("latin1")) },
  { mime: "image/webp", extension: ".webp", reconnu: (o) => o.subarray(0, 4).toString("latin1") === "RIFF" && o.subarray(8, 12).toString("latin1") === "WEBP" },
  { mime: "application/pdf", extension: ".pdf", reconnu: (o) => o.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/svg+xml", extension: ".svg", reconnu: (o) => /^﻿?\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE[^>]*>\s*)?<svg[\s>]/i.test(o.subarray(0, 2048).toString("utf8")) },
];

export const FORMATS_ACCEPTES = "PNG, JPEG, GIF, WebP, SVG ou PDF";

// Le contenu est-il d'un format accepté ? (sert aussi à contrôler un import avant d'écrire quoi que ce soit)
export const formatAccepte = (contenu: Buffer) => FORMATS.some((f) => f.reconnu(contenu));
export const typePiece = (type: unknown) => (typeof type === "string" ? TYPES_PIECES[type] : undefined);

const COLONNES = "id, lancement, type, url, fichier, nom, mime, taille, ajoutee_par, cree_le";

async function exigerBrouillon(base: Requeteur, lancement: string) {
  if (!UUID.test(lancement)) throw new ErreurMetier(404, "Lancement introuvable");
  const r = await base.query("SELECT etat FROM creative.lancements WHERE id = $1", [lancement]);
  if (!r.rows.length) throw new ErreurMetier(404, "Lancement introuvable");
  if (r.rows[0].etat !== "brouillon") throw new ErreurMetier(409, "Ce lancement n'est plus un brouillon : ses pièces ne se modifient plus.");
}

function regle(type: unknown): Regle {
  const r = typeof type === "string" ? TYPES_PIECES[type] : undefined;
  if (!r) throw new ErreurMetier(400, "Type de pièce inconnu.");
  return r;
}

export function adresseValide(valeur: unknown): string {
  const brut = typeof valeur === "string" ? valeur.trim() : "";
  if (!brut || brut.length > 2000) throw new ErreurMetier(400, "Certains champs sont à corriger.", { url: "Saisissez une adresse complète, par exemple https://www.exemple.fr." });
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(brut) ? brut : `https://${brut}`);
  } catch {
    throw new ErreurMetier(400, "Certains champs sont à corriger.", { url: "Cette adresse n'est pas lisible." });
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname.includes(".") || url.username || url.password) {
    throw new ErreurMetier(400, "Certains champs sont à corriger.", { url: "Seules les adresses http et https sont acceptées." });
  }
  return url.href;
}

export async function lister(base: Requeteur, lancement: string) {
  if (!UUID.test(lancement)) throw new ErreurMetier(404, "Lancement introuvable");
  const r = await base.query(`SELECT ${COLONNES} FROM creative.pieces WHERE lancement = $1 ORDER BY cree_le, id`, [lancement]);
  return r.rows;
}

// Types obligatoires encore absents, par leur libellé.
export async function manque(base: Requeteur, lancement: string): Promise<string[]> {
  const r = await base.query("SELECT DISTINCT type FROM creative.pieces WHERE lancement = $1", [lancement]);
  const presents = new Set(r.rows.map((l) => l.type));
  return Object.entries(TYPES_PIECES).filter(([type, regleType]) => regleType.obligatoire && !presents.has(type)).map(([, regleType]) => regleType.libelle);
}

async function retirerExistantes(base: Requeteur, dossier: string, lancement: string, type: string) {
  const r = await base.query("DELETE FROM creative.pieces WHERE lancement = $1 AND type = $2 RETURNING fichier", [lancement, type]);
  for (const l of r.rows) if (l.fichier) await rm(path.join(dossier, lancement, l.fichier), { force: true });
}

export async function ajouterLien(base: Requeteur, dossier: string, lancement: string, auteur: string, corps: any) {
  await exigerBrouillon(base, lancement);
  const type = corps?.type;
  if (!regle(type).lien) throw new ErreurMetier(400, "Cette pièce se dépose en fichier, pas en lien.");
  const url = adresseValide(corps?.url);
  if (regle(type).unique) await retirerExistantes(base, dossier, lancement, type);
  const r = await base.query(
    `INSERT INTO creative.pieces (lancement, type, url, nom, ajoutee_par) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLONNES}`,
    [lancement, type, url, new URL(url).hostname, auteur],
  );
  return r.rows[0];
}

export async function ajouterFichier(
  base: Requeteur,
  dossier: string,
  lancement: string,
  auteur: string,
  piece: { type: unknown; nom: string; contenu: Buffer },
) {
  await exigerBrouillon(base, lancement);
  if (!regle(piece.type).fichier) throw new ErreurMetier(400, "Cette pièce se saisit en lien, pas en fichier.");
  const type = piece.type as string;
  if (!piece.contenu.length) throw new ErreurMetier(400, "Ce fichier est vide.");
  const format = FORMATS.find((f) => f.reconnu(piece.contenu));
  if (!format) throw new ErreurMetier(415, `Format non accepté. Déposez un fichier ${FORMATS_ACCEPTES}.`);
  const nom = (piece.nom || "fichier").replace(/[\u0000-\u001f\\/]/g, " ").trim().slice(0, 200) || "fichier";
  if (regle(type).unique) await retirerExistantes(base, dossier, lancement, type);
  const r = await base.query(
    `INSERT INTO creative.pieces (lancement, type, fichier, nom, mime, taille, ajoutee_par)
     VALUES ($1, $2, gen_random_uuid()::text || $3, $4, $5, $6, $7) RETURNING ${COLONNES}`,
    [lancement, type, format.extension, nom, format.mime, piece.contenu.length, auteur],
  );
  const ligne = r.rows[0];
  try {
    await mkdir(path.join(dossier, lancement), { recursive: true });
    await writeFile(path.join(dossier, lancement, ligne.fichier), piece.contenu, { flag: "wx" });
  } catch (e) {
    await base.query("DELETE FROM creative.pieces WHERE id = $1", [ligne.id]);
    throw e;
  }
  return ligne;
}

export async function supprimer(base: Requeteur, dossier: string, id: string) {
  if (!UUID.test(id)) throw new ErreurMetier(404, "Pièce introuvable");
  const trouvee = await base.query("SELECT lancement FROM creative.pieces WHERE id = $1", [id]);
  if (!trouvee.rows.length) throw new ErreurMetier(404, "Pièce introuvable");
  await exigerBrouillon(base, trouvee.rows[0].lancement);
  const r = await base.query("DELETE FROM creative.pieces WHERE id = $1 RETURNING lancement, fichier", [id]);
  for (const l of r.rows) if (l.fichier) await rm(path.join(dossier, l.lancement, l.fichier), { force: true });
}

// Pour servir un fichier : son chemin sur le disque, son type et son nom d'origine.
export async function fichier(base: Requeteur, dossier: string, id: string) {
  if (!UUID.test(id)) throw new ErreurMetier(404, "Fichier introuvable");
  const r = await base.query("SELECT lancement, fichier, nom, mime FROM creative.pieces WHERE id = $1 AND fichier IS NOT NULL", [id]);
  if (!r.rows.length) throw new ErreurMetier(404, "Fichier introuvable");
  const l = r.rows[0];
  return { chemin: path.join(dossier, l.lancement, l.fichier), mime: l.mime as string, nom: l.nom as string };
}
