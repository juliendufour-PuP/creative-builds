// Référentiel des hooks : typologies de concept, typologies de hook et tableau qui les relie.
// Mélissa le tient dans un artefact claude.ai ; le créateur télécharge le fichier et l'importe ici.
// Sans import, l'application se sert du référentiel de départ livré avec elle.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Requeteur } from "./base.ts";
import { ErreurMetier } from "./erreurs.ts";

export const FORMAT = "creative-builds-referentiel";
export const TAILLE_MAX_IMPORT = 2 * 1024 * 1024;
// Lien de l'artefact où le référentiel se modifie (réservé aux éditeurs, lisible par l'organisation une fois partagé).
export const ADRESSE_ARTEFACT = "https://claude.ai/artifact/UCJpYngLTRa5YaGsjvNbDc";

export type TypologieConcept = { id: string; nom: string; description: string };
export type TypologieHook = { id: string; nom: string; formule: string; exemple: string };
export type Lien = { concept: string; hook: string; rang: 1 | 2 | 3 | null };
export type Referentiel = { modifie_le: string | null; typologies_concept: TypologieConcept[]; typologies_hook: TypologieHook[]; matrice: Lien[] };

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/i;
const illisible = (detail: string) => new ErreurMetier(400, `Ce fichier n'est pas un référentiel lisible (${detail}).`);
const texte = (v: unknown, max: number, obligatoire: boolean, quoi: string) => {
  const t = typeof v === "string" ? v.trim() : v == null ? "" : null;
  if (t === null || t.length > max || (obligatoire && !t)) throw illisible(quoi);
  return t;
};

// Contrôle complet avant toute écriture. Une ligne sans ses trois hooks est acceptée : Mélissa peut importer un travail en cours.
export function lireReferentiel(d: any): Referentiel {
  if (d?.format !== FORMAT) throw new ErreurMetier(400, "Ce fichier n'est pas un référentiel téléchargé depuis l'artefact « Référentiel des hooks ».");
  if (d.version !== 1) throw new ErreurMetier(400, "Ce référentiel vient d'une version plus récente de Creative Builds. Mettez l'application à jour.");
  const unique = (liste: any[], quoi: string) => {
    if (!Array.isArray(liste) || !liste.length || liste.length > 200) throw illisible(`${quoi} absentes`);
    const vus = new Set<string>();
    for (const x of liste) {
      if (typeof x?.id !== "string" || !ID.test(x.id) || vus.has(x.id)) throw illisible(`identifiant de ${quoi} incorrect`);
      vus.add(x.id);
    }
    return vus;
  };
  const idsConcepts = unique(d.typologies_concept, "typologies de concept");
  const idsHooks = unique(d.typologies_hook, "typologies de hook");
  const typologies_concept = d.typologies_concept.map((c: any) => ({ id: c.id, nom: texte(c.nom, 80, true, "nom de typologie"), description: texte(c.description, 600, false, "description") }));
  const typologies_hook = d.typologies_hook.map((x: any) => ({ id: x.id, nom: texte(x.nom, 80, true, "nom de hook"), formule: texte(x.formule, 600, false, "formule"), exemple: texte(x.exemple, 600, false, "exemple") }));

  if (!Array.isArray(d.matrice) || d.matrice.length > 20000) throw illisible("tableau absent");
  const paires = new Set<string>();
  const rangs = new Set<string>();
  const matrice: Lien[] = d.matrice.map((l: any) => {
    if (!idsConcepts.has(l?.concept) || !idsHooks.has(l?.hook)) throw illisible("case du tableau sans typologie");
    const rang = l.rang ?? null;
    if (rang !== null && ![1, 2, 3].includes(rang)) throw illisible("rang de hook incorrect");
    if (paires.has(`${l.concept}|${l.hook}`)) throw illisible("case du tableau en double");
    paires.add(`${l.concept}|${l.hook}`);
    if (rang !== null) {
      if (rangs.has(`${l.concept}|${rang}`)) throw illisible(`deux hooks en Hook ${rang} sur une même ligne`);
      rangs.add(`${l.concept}|${rang}`);
    }
    return { concept: l.concept, hook: l.hook, rang };
  });
  const date = typeof d.modifie_le === "string" && !Number.isNaN(Date.parse(d.modifie_le)) ? new Date(d.modifie_le).toISOString() : null;
  return { modifie_le: date, typologies_concept, typologies_hook, matrice };
}

const DEPART = lireReferentiel(JSON.parse(readFileSync(path.join(import.meta.dirname, "referentiel-depart.json"), "utf8")));

// Typologies de concept dont la ligne n'a pas ses Hooks 1, 2 et 3.
export function incompletes(r: Referentiel) {
  return r.typologies_concept
    .filter((c) => [1, 2, 3].some((rang) => !r.matrice.some((l) => l.concept === c.id && l.rang === rang)))
    .map((c) => c.nom);
}

function reponse(r: Referentiel, etat: { source: "depart" | "import"; importe_le: string | null; importe_par: string | null }) {
  return { referentiel: r, etat: { ...etat, modifie_le: r.modifie_le, adresse_artefact: ADRESSE_ARTEFACT }, incompletes: incompletes(r) };
}

export async function lire(base: Requeteur) {
  const res = await base.query("SELECT contenu, importe_le, importe_par FROM creative.referentiel");
  if (!res.rows.length) return reponse(DEPART, { source: "depart", importe_le: null, importe_par: null });
  const l = res.rows[0];
  return reponse(l.contenu as Referentiel, { source: "import", importe_le: new Date(l.importe_le).toISOString(), importe_par: l.importe_par });
}

export async function importer(base: Requeteur, auteur: string, donnees: unknown) {
  const r = lireReferentiel(donnees);
  const actuel = await base.query("SELECT modifie_le FROM creative.referentiel");
  const avant = actuel.rows[0]?.modifie_le ? new Date(actuel.rows[0].modifie_le) : null;
  if (avant && r.modifie_le && new Date(r.modifie_le) < avant) {
    const jour = avant.toLocaleString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    throw new ErreurMetier(409, `Ce fichier est plus ancien que le référentiel déjà importé (modifié le ${jour}). Téléchargez la dernière version depuis l'artefact.`);
  }
  await base.query(
    `INSERT INTO creative.referentiel (unique_ligne, contenu, modifie_le, importe_le, importe_par) VALUES (true, $1::jsonb, $2, now(), $3)
     ON CONFLICT (unique_ligne) DO UPDATE SET contenu = EXCLUDED.contenu, modifie_le = EXCLUDED.modifie_le, importe_le = now(), importe_par = EXCLUDED.importe_par`,
    [JSON.stringify(r), r.modifie_le, auteur],
  );
  return lire(base);
}
