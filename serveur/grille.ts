// Grille des 27 : 3 concepts × 3 hooks × 3 placements, chaque emplacement étant une vidéo ou un statique.
// Module pur, sans appel externe.
import { NB_CONCEPTS, NB_HOOKS, type Levier } from "./leviers.ts";

export type TypeAsset = "video" | "statique";
export type Case = { concept: number; hook: number; placement: string; type: TypeAsset };
export type Corrections = Record<string, TypeAsset>;
export type Grille = { cases: Case[]; videos: number; statiques: number };

export const cleCase = (c: { concept: number; hook: number; placement: string }) => `${c.concept}.${c.hook}.${c.placement}`;

export function nbCases(levier: Levier) {
  return NB_CONCEPTS * NB_HOOKS * levier.placements.length;
}

// Les vidéos remplissent les placements dans l'ordre de priorité du levier, puis concept par concept, hook par hook.
export function repartir(levier: Levier, nbVideos: number): Case[] {
  const total = nbCases(levier);
  if (!Number.isInteger(nbVideos) || nbVideos < 0 || nbVideos > total) throw new RangeError(`Nombre de vidéos hors limites : ${nbVideos}`);
  const videos = new Set<string>();
  const parPriorite = [...levier.placements].sort((a, b) => a.prioriteVideo - b.prioriteVideo);
  for (const placement of parPriorite) {
    for (let concept = 1; concept <= NB_CONCEPTS; concept++) {
      for (let hook = 1; hook <= NB_HOOKS; hook++) {
        if (videos.size < nbVideos) videos.add(cleCase({ concept, hook, placement: placement.id }));
      }
    }
  }
  const cases: Case[] = [];
  for (let concept = 1; concept <= NB_CONCEPTS; concept++) {
    for (let hook = 1; hook <= NB_HOOKS; hook++) {
      for (const placement of levier.placements) {
        const c = { concept, hook, placement: placement.id };
        cases.push({ ...c, type: videos.has(cleCase(c)) ? "video" : "statique" });
      }
    }
  }
  return cases;
}

export function calculerGrille(levier: Levier, nbVideos: number, corrections: Corrections = {}): Grille {
  const cases = repartir(levier, nbVideos).map((c) => ({ ...c, type: corrections[cleCase(c)] ?? c.type }));
  const videos = cases.filter((c) => c.type === "video").length;
  return { cases, videos, statiques: cases.length - videos };
}
