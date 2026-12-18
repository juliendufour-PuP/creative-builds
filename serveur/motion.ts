// Génération des vidéos de motion design (essai HyperFrames du 18/12/2026) : une vidéo verticale par couple
// concept + hook validé. Pour chacune, le Claude Code du poste écrit le scénario (redaction.ts), le gabarit
// le met en page (composition-motion.ts) et HyperFrames le rend en MP4 (rendeur-hyperframes.ts).
// Les vidéos se font une à une, en tâche de fond : le créateur peut fermer la page, l'état est en base.
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { Requeteur } from "./base.ts";
import { ErreurMetier } from "./erreurs.ts";
import { NB_CONCEPTS, NB_HOOKS } from "./leviers.ts";
import * as lancements from "./lancements.ts";
import * as pieces from "./pieces.ts";
import { contexte, lister as listerConcepts, versTextes } from "./concepts.ts";
import { ErreurRedaction, type Redacteur } from "./redaction.ts";
import { composerHtml, DUREE_TOTALE } from "./composition-motion.ts";
import { ErreurRendu, type Rendeur } from "./rendeur-hyperframes.ts";

export type Moyens = { redacteur: Redacteur | null | undefined; rendeur: Rendeur | null | undefined; dossierFichiers: string; modele?: string };

const IMAGES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"]);
const NB_PHOTOS_MAX = 3;
const EN_COURS = ["en_attente", "scenario", "rendu"];

// File d'attente du poste : une vidéo à la fois (le rendu occupe Chrome et le processeur).
type Tache = { id: string; concept: number; hook: number; moyens: Moyens; base: Requeteur };
const file: Tache[] = [];
const progres = new Map<string, number>();
let actif: Promise<void> | null = null;
const cleTache = (id: string, c: number, k: number) => `${id}:${c}:${k}`;

const rang = (v: string, max: number) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new ErreurMetier(404, "Vidéo introuvable");
  return n;
};

async function exigerValide(base: Requeteur, id: string) {
  const l = await lancements.lire(base, id);
  if (l.etat === "brouillon" || l.etat === "concepts_proposes") throw new ErreurMetier(409, "Validez d'abord les concepts et les hooks.");
  return l;
}

async function exigerMoyens(m: Moyens) {
  if (!m.redacteur) throw new ErreurMetier(503, "La rédaction par Claude n'est pas disponible ici. Ouvrez Creative Builds sur votre poste, avec Claude Code installé et connecté.");
  if (!m.rendeur) throw new ErreurMetier(503, "Le rendu des vidéos n'est pas disponible ici. Ouvrez Creative Builds sur votre poste.");
  const [r, v] = await Promise.all([m.redacteur.disponible(), m.rendeur.disponible()]);
  if (!r.ok) throw new ErreurMetier(503, r.message);
  if (!v.ok) throw new ErreurMetier(503, v.message);
}

export async function disponibilite(m: Moyens) {
  if (!m.rendeur) return { ok: false, moteur: null, message: "Le rendu des vidéos n'est pas disponible ici. Ouvrez Creative Builds sur votre poste." };
  return m.rendeur.disponible();
}

export async function lister(base: Requeteur, id: string) {
  await lancements.lire(base, id);
  const r = await base.query(
    "SELECT concept, hook, etat, consigne, scenario, fichier, message, essais, duree_ms, modifie_le FROM creative.motions WHERE lancement = $1 ORDER BY concept, hook",
    [id],
  );
  const motions = r.rows.map((m) => ({
    ...m,
    progres: m.etat === "rendu" ? progres.get(cleTache(id, m.concept, m.hook)) ?? 0 : null,
    video: m.etat === "pret" && m.fichier ? `/api/lancements/${id}/motions/${m.concept}/${m.hook}/video?v=${encodeURIComponent(m.fichier)}` : null,
  }));
  return { motions, duree: DUREE_TOTALE, en_cours: motions.some((m) => EN_COURS.includes(m.etat)) };
}

function planifier(t: Tache) {
  if (!file.some((x) => cleTache(x.id, x.concept, x.hook) === cleTache(t.id, t.concept, t.hook))) file.push(t);
  if (!actif) actif = traiterFile().finally(() => (actif = null));
}

async function traiterFile() {
  while (file.length) {
    const t = file.shift()!;
    try {
      await produire(t);
    } catch (e) {
      console.error("Génération motion :", e);
    }
  }
}

// Attend que la file soit vide (tests, arrêt propre).
export async function attendreFile() {
  while (actif) await actif;
}

async function etat(base: Requeteur, t: Tache, valeurs: Record<string, unknown>) {
  const cles = Object.keys(valeurs);
  const sets = cles.map((c, i) => `${c} = $${i + 4}${c === "scenario" ? "::jsonb" : ""}`).join(", ");
  await base.query(
    `UPDATE creative.motions SET ${sets}, modifie_le = now() WHERE lancement = $1 AND concept = $2 AND hook = $3`,
    [t.id, t.concept, t.hook, ...cles.map((c) => (c === "scenario" ? JSON.stringify(valeurs[c]) : valeurs[c]))],
  );
}

// Logo et photos du client, copiés dans le dossier du projet HyperFrames (qui n'a accès qu'à son dossier).
async function preparerFichiers(base: Requeteur, dossierFichiers: string, id: string, projet: string) {
  const liste = (await pieces.lister(base, id)).filter((p) => p.fichier && IMAGES.has(p.mime));
  await mkdir(path.join(projet, "assets"), { recursive: true });
  const copier = async (p: any, nom: string) => {
    const cible = `assets/${nom}${path.extname(p.fichier)}`;
    await copyFile(path.join(dossierFichiers, id, p.fichier), path.join(projet, cible));
    return cible;
  };
  const logoPiece = liste.find((p) => p.type === "logo");
  const logo = logoPiece ? await copier(logoPiece, "logo") : null;
  const photos: string[] = [];
  for (const p of liste.filter((x) => x.type === "contenu" || x.type === "capture").slice(0, NB_PHOTOS_MAX)) photos.push(await copier(p, `photo-${photos.length + 1}`));
  return { logo, photos };
}

async function produire(t: Tache) {
  const { base, moyens } = t;
  const cle = cleTache(t.id, t.concept, t.hook);
  const debut = Date.now();
  const projet = path.join(os.tmpdir(), "creative-builds-motion", `${t.id}-c${t.concept}-h${t.hook}`);
  try {
    const ligne = (await base.query("SELECT consigne, fichier FROM creative.motions WHERE lancement = $1 AND concept = $2 AND hook = $3", [t.id, t.concept, t.hook])).rows[0];
    if (!ligne) return;
    await base.query("UPDATE creative.motions SET etat = 'scenario', message = '', essais = essais + 1, modifie_le = now() WHERE lancement = $1 AND concept = $2 AND hook = $3", [t.id, t.concept, t.hook]);
    const l = await lancements.lire(base, t.id);
    const concepts = versTextes((await listerConcepts(base, t.id)).concepts);
    await rm(projet, { recursive: true, force: true });
    const { logo, photos } = await preparerFichiers(base, moyens.dossierFichiers, t.id, projet);
    if (!moyens.redacteur || !moyens.rendeur) throw new ErreurRendu("Rédaction ou rendu indisponible sur ce poste.");
    const scenario = await moyens.redacteur.scenariser(contexte(l), t.concept, concepts[t.concept - 1], t.hook, {
      consigne: ligne.consigne,
      nbPhotos: photos.length,
      modele: moyens.modele,
    });
    await etat(base, t, { etat: "rendu", scenario });
    progres.set(cle, 0);
    await writeFile(path.join(projet, "index.html"), composerHtml({ scenario, palette: l.marque?.palette ?? [], logo, photos, client: l.client, mention: l.contraintes?.mentions_obligatoires }), "utf8");
    const relatif = `motion/c${t.concept}-h${t.hook}-${Date.now()}.mp4`;
    await mkdir(path.join(moyens.dossierFichiers, t.id, "motion"), { recursive: true });
    await moyens.rendeur.rendre(projet, path.join(moyens.dossierFichiers, t.id, relatif), (p) => progres.set(cle, p));
    await etat(base, t, { etat: "pret", fichier: relatif, duree_ms: Date.now() - debut, message: "" });
    if (ligne.fichier && ligne.fichier !== relatif) await rm(path.join(moyens.dossierFichiers, t.id, ligne.fichier), { force: true });
  } catch (e) {
    const message = e instanceof ErreurRendu || e instanceof ErreurRedaction || e instanceof ErreurMetier ? e.message : "La vidéo n'a pas pu être produite.";
    if (!(e instanceof ErreurRendu || e instanceof ErreurRedaction)) console.error("Génération motion :", e);
    await etat(base, t, { etat: "echec", message, duree_ms: Date.now() - debut }).catch(() => {});
  } finally {
    progres.delete(cle);
    await rm(projet, { recursive: true, force: true }).catch(() => {});
  }
}

// Lance les vidéos de tous les hooks validés ; celles déjà prêtes ou en cours ne sont pas relancées.
export async function lancer(base: Requeteur, moyens: Moyens, id: string) {
  await exigerValide(base, id);
  await exigerMoyens(moyens);
  const r = await base.query(
    `INSERT INTO creative.motions (lancement, concept, hook)
     SELECT lancement, concept, rang FROM creative.hooks WHERE lancement = $1
     ON CONFLICT (lancement, concept, hook) DO UPDATE SET etat = 'en_attente', message = '', modifie_le = now()
       WHERE creative.motions.etat = 'echec'
     RETURNING concept, hook`,
    [id],
  );
  for (const m of r.rows) planifier({ id, concept: m.concept, hook: m.hook, moyens, base });
  return lister(base, id);
}

// Nouvelle version d'une vidéo, avec une consigne libre facultative.
export async function regenerer(base: Requeteur, moyens: Moyens, id: string, conceptTexte: string, hookTexte: string, corps: any) {
  const c = rang(conceptTexte, NB_CONCEPTS);
  const k = rang(hookTexte, NB_HOOKS);
  await exigerValide(base, id);
  const consigne = typeof corps?.consigne === "string" ? corps.consigne.trim() : "";
  if (consigne.length > 500) throw new ErreurMetier(400, "La consigne dépasse 500 caractères.", { consigne: "La consigne dépasse 500 caractères." });
  await exigerMoyens(moyens);
  const r = await base.query(
    `INSERT INTO creative.motions (lancement, concept, hook, consigne) VALUES ($1, $2, $3, $4)
     ON CONFLICT (lancement, concept, hook) DO UPDATE SET etat = 'en_attente', consigne = $4, message = '', modifie_le = now()
       WHERE creative.motions.etat IN ('pret', 'echec')
     RETURNING concept`,
    [id, c, k, consigne],
  );
  if (!r.rows.length) throw new ErreurMetier(409, "Cette vidéo est déjà en cours de production.");
  planifier({ id, concept: c, hook: k, moyens, base });
  return lister(base, id);
}

// Fichier d'une vidéo prête, pour la servir.
export async function fichierVideo(base: Requeteur, dossierFichiers: string, id: string, conceptTexte: string, hookTexte: string) {
  const c = rang(conceptTexte, NB_CONCEPTS);
  const k = rang(hookTexte, NB_HOOKS);
  await lancements.lire(base, id);
  const r = await base.query("SELECT fichier FROM creative.motions WHERE lancement = $1 AND concept = $2 AND hook = $3 AND etat = 'pret'", [id, c, k]);
  if (!r.rows[0]?.fichier) throw new ErreurMetier(404, "Vidéo introuvable");
  return path.join(dossierFichiers, id, r.rows[0].fichier);
}

// Au démarrage : les vidéos restées en cours ont été interrompues par la fermeture de l'application.
export async function signalerInterrompues(base: Requeteur) {
  await base.query(
    "UPDATE creative.motions SET etat = 'echec', message = 'Production interrompue par la fermeture de l''application. Relancez-la.', modifie_le = now() WHERE etat IN ('en_attente', 'scenario', 'rendu')",
  );
}
