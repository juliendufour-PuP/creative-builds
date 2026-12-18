// Export et import d'un lancement : un fichier JSON qui passe d'un poste à l'autre (réglages, marque,
// pièces du client avec leurs fichiers, concepts et hooks). Le budget dépensé ne suit pas.
// Les vidéos prêtes suivent avec leur fichier MP4 (rendues par HyperFrames ou déposées) : l'import les recrée
// quand les concepts sont validés. Les autres (en échec, en cours) suivent pour mémoire seulement.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Requeteur } from "./base.ts";
import { ErreurMetier } from "./erreurs.ts";
import { NB_CONCEPTS, NB_HOOKS } from "./leviers.ts";
import * as lancements from "./lancements.ts";
import * as pieces from "./pieces.ts";
import * as concepts from "./concepts.ts";
import { LIMITES } from "./redaction.ts";
import * as motion from "./motion.ts";
import * as notes from "./notes.ts";

export const FORMAT = "creative-builds-lancement";
export const TAILLE_MAX_IMPORT = 150 * 1024 * 1024;
const ETATS_IMPORTABLES = new Set(["brouillon", "concepts_proposes", "concepts_valides"]);
const CLES_MARQUE = ["resume", "palette", "palette_site", "images", "source", "charte", "lu_le", "erreur"];

export async function exporter(base: Requeteur, dossier: string, id: string) {
  const l = await lancements.lire(base, id);
  const liste = await pieces.lister(base, id);
  const elements = [];
  for (const p of liste) {
    if (p.url) elements.push({ type: p.type, url: p.url });
    else {
      let contenu: Buffer;
      try {
        contenu = await readFile(path.join(dossier, id, p.fichier));
      } catch {
        throw new ErreurMetier(500, `Le fichier « ${p.nom} » est introuvable sur ce poste : l'export est impossible.`);
      }
      elements.push({ type: p.type, nom: p.nom, contenu: contenu.toString("base64") });
    }
  }
  const { concepts: liste_concepts } = await concepts.lister(base, id);
  const { motions } = await motion.lister(base, id);
  const videos = new Map<string, string>();
  for (const m of motions as any[]) {
    if (m.etat !== "pret" || !m.fichier) continue;
    try {
      videos.set(`${m.concept}-${m.hook}`, (await readFile(path.join(dossier, id, m.fichier))).toString("base64"));
    } catch {
      // Fichier disparu du poste : la vidéo suit pour mémoire, sans fichier.
    }
  }
  const liste_notes = await notes.lister(base, id);
  return {
    format: FORMAT,
    version: 1,
    exporte_le: new Date().toISOString(),
    lancement: {
      client: l.client,
      levier: l.levier,
      produit: l.produit,
      objectif: l.objectif,
      recommandation: l.recommandation,
      contraintes: l.contraintes,
      nb_videos: l.nb_videos,
      corrections: l.corrections,
      plafond: l.plafond,
      marque: l.marque,
      etat: l.etat,
      auteur: l.auteur,
    },
    pieces: elements,
    concepts: liste_concepts.map((c) => ({
      rang: c.rang,
      motivation: c.motivation,
      frein: c.frein,
      benefice: c.benefice,
      description: c.description,
      origine: c.origine,
      hooks: c.hooks.map((h) => ({ rang: h.rang, texte: h.texte, origine: h.origine })),
    })),
    motions: motions.map((m: any) => ({
      concept: m.concept,
      hook: m.hook,
      etat: m.etat,
      consigne: m.consigne,
      scenario: m.scenario,
      essais: m.essais,
      source: m.source,
      nom_depot: m.nom_depot,
      modifie_le: m.modifie_le,
      video: videos.get(`${m.concept}-${m.hook}`),
    })),
    notes: liste_notes.map((n: any) => ({ texte: n.texte, x: n.x, y: n.y, couleur: n.couleur, auteur: n.auteur })),
  };
}

const illisible = (detail: string) => new ErreurMetier(400, `Ce fichier n'est pas un lancement Creative Builds lisible (${detail}).`);
const texte = (v: unknown, max: number, obligatoire: boolean, nom: string) => {
  if (typeof v !== "string" || (obligatoire && !v.trim()) || v.length > max) throw illisible(nom);
  return v.trim();
};
const origine = (v: unknown) => (typeof v === "string" && /^[a-z-]{1,30}$/.test(v) ? v : "import");

// Tout est contrôlé avant la moindre écriture : un fichier abîmé ne laisse pas de lancement à moitié importé.
function lireImport(d: any) {
  if (d?.format !== FORMAT) throw new ErreurMetier(400, "Ce fichier n'est pas un lancement exporté de Creative Builds.");
  if (d.version !== 1) throw new ErreurMetier(400, "Ce fichier vient d'une version plus récente de Creative Builds. Mettez l'application à jour.");
  const l = d.lancement;
  if (!l || typeof l !== "object") throw illisible("lancement absent");

  const elements = (Array.isArray(d.pieces) ? d.pieces : []).map((p: any) => {
    const regle = pieces.typePiece(p?.type);
    if (!regle) throw illisible("pièce de type inconnu");
    if (typeof p.url === "string") {
      if (!regle.lien) throw illisible("pièce en lien inattendue");
      return { type: p.type, url: pieces.adresseValide(p.url) };
    }
    if (!regle.fichier || typeof p.contenu !== "string") throw illisible("fichier de pièce absent");
    const contenu = Buffer.from(p.contenu, "base64");
    if (!contenu.length || contenu.length > pieces.TAILLE_MAX_FICHIER || !pieces.formatAccepte(contenu)) throw illisible(`fichier « ${String(p.nom ?? "")} » refusé`);
    return { type: p.type, nom: typeof p.nom === "string" ? p.nom : "fichier", contenu };
  });

  const liste = Array.isArray(d.concepts) ? d.concepts : [];
  const etat = ETATS_IMPORTABLES.has(l.etat) && liste.length ? l.etat : "brouillon";
  if (etat !== "brouillon" && liste.length !== NB_CONCEPTS) throw illisible(`${NB_CONCEPTS} concepts attendus`);
  const lus = etat === "brouillon" ? [] : liste.map((c: any, i: number) => {
    if (!Array.isArray(c?.hooks) || c.hooks.length !== NB_HOOKS) throw illisible(`${NB_HOOKS} hooks attendus par concept`);
    return {
      rang: i + 1,
      motivation: texte(c.motivation, LIMITES.motivation, true, "motivation"),
      frein: texte(c.frein, LIMITES.frein, true, "frein"),
      benefice: texte(c.benefice, LIMITES.benefice, true, "bénéfice"),
      description: texte(c.description ?? "", LIMITES.description, false, "description"),
      origine: origine(c.origine),
      hooks: c.hooks.map((h: any, k: number) => ({ rang: k + 1, texte: texte(h?.texte, LIMITES.hook, true, "hook"), origine: origine(h?.origine) })),
    };
  });

  // Vidéos prêtes, avec un vrai MP4 : une vidéo illisible est laissée de côté, sans bloquer l'import.
  const videos = etat !== "concepts_valides" ? [] : (Array.isArray(d.motions) ? d.motions : []).flatMap((m: any) => {
    if (m?.etat !== "pret" || typeof m.video !== "string") return [];
    if (!Number.isInteger(m.concept) || m.concept < 1 || m.concept > NB_CONCEPTS || !Number.isInteger(m.hook) || m.hook < 1 || m.hook > NB_HOOKS) return [];
    const contenu = Buffer.from(m.video, "base64");
    if (contenu.length > motion.TAILLE_MAX_VIDEO || !motion.estMp4(contenu)) return [];
    return [{
      concept: m.concept,
      hook: m.hook,
      contenu,
      scenario: m.scenario && typeof m.scenario === "object" ? m.scenario : null,
      consigne: typeof m.consigne === "string" ? m.consigne.slice(0, 500) : "",
      essais: Number.isInteger(m.essais) && m.essais >= 0 ? m.essais : 1,
      source: m.source === "depot" ? "depot" : "hyperframes",
      nom_depot: typeof m.nom_depot === "string" ? m.nom_depot.slice(0, 200) : null,
    }];
  });

  const marque: Record<string, unknown> = {};
  if (l.marque && typeof l.marque === "object") for (const cle of CLES_MARQUE) if (l.marque[cle] !== undefined) marque[cle] = l.marque[cle];
  return { l, elements, etat, concepts: lus, marque, videos };
}

export async function importer(base: Requeteur, dossier: string, auteur: string, donnees: unknown) {
  const { l, elements, etat, concepts: lus, marque, videos } = lireImport(donnees);
  // Mêmes contrôles qu'une saisie : un champ refusé arrête l'import avant toute écriture.
  const cree = await lancements.creer(base, auteur, {
    client: l.client,
    levier: l.levier,
    produit: l.produit,
    objectif: l.objectif,
    recommandation: l.recommandation,
    contraintes: l.contraintes,
    nb_videos: l.nb_videos,
    corrections: l.corrections,
    plafond: l.plafond,
    marque: { resume: typeof marque.resume === "string" ? marque.resume : "", palette: Array.isArray(marque.palette) ? marque.palette : [] },
  });
  const id = cree.id;
  for (const p of elements) {
    if ("url" in p) await pieces.ajouterLien(base, dossier, id, auteur, p);
    else await pieces.ajouterFichier(base, dossier, id, auteur, p);
  }
  await lancements.enregistrerMarque(base, id, { ...cree.marque, ...marque });
  if (etat !== "brouillon") {
    await base.query(
      `WITH maj AS (
         UPDATE creative.lancements SET etat = $4, modifie_le = now() WHERE id = $1 AND etat = 'brouillon' RETURNING id
       ), c AS (
         INSERT INTO creative.concepts (lancement, rang, motivation, frein, benefice, description, origine)
         SELECT maj.id, x.rang, x.motivation, x.frein, x.benefice, x.description, x.origine
         FROM maj, jsonb_to_recordset($2::jsonb) AS x(rang int, motivation text, frein text, benefice text, description text, origine text)
         RETURNING rang
       )
       INSERT INTO creative.hooks (lancement, concept, rang, texte, origine)
       SELECT maj.id, y.concept, y.rang, y.texte, y.origine
       FROM maj, jsonb_to_recordset($3::jsonb) AS y(concept int, rang int, texte text, origine text)
       RETURNING rang`,
      [
        id,
        JSON.stringify(lus.map(({ hooks, ...c }: any) => c)),
        JSON.stringify(lus.flatMap((c: any) => c.hooks.map((h: any) => ({ concept: c.rang, ...h })))),
        etat,
      ],
    );
  }
  await motion.recreer(base, dossier, id, videos);
  await notes.recreer(base, id, auteur, (donnees as any)?.notes);
  return lancements.lire(base, id);
}
