// Configuration des leviers : ajouter un levier revient à ajouter une entrée ici.
export type Placement = {
  id: string;
  nom: string;
  ratio: string;
  // Ordre dans lequel les vidéos remplissent les placements : 1 d'abord.
  prioriteVideo: number;
};

export type Levier = { id: string; nom: string; placements: Placement[] };

export const LEVIERS: Record<string, Levier> = {
  sma: {
    id: "sma",
    nom: "SMA (publicités Meta)",
    placements: [
      { id: "fil", nom: "Fil", ratio: "4:5", prioriteVideo: 3 },
      { id: "story", nom: "Story", ratio: "9:16", prioriteVideo: 2 },
      { id: "reel", nom: "Reel", ratio: "9:16", prioriteVideo: 1 },
    ],
  },
};

export const NB_CONCEPTS = 3;
export const NB_HOOKS = 3;
export const NB_VIDEOS_DEFAUT = 13;

// Contraintes du formulaire : liste extensible, stockée telle quelle dans le lancement.
export type Contrainte = { cle: string; libelle: string; type: "texte" | "texte_long" | "date"; aide?: string };

export const CONTRAINTES: Contrainte[] = [
  { cle: "cible", libelle: "Cible", type: "texte", aide: "Qui doit voir ces publicités." },
  { cle: "ton", libelle: "Ton", type: "texte", aide: "Par exemple : chaleureux, expert, direct." },
  { cle: "mentions_obligatoires", libelle: "Mentions obligatoires", type: "texte_long", aide: "Mentions légales, conditions de l'offre." },
  { cle: "interdits", libelle: "Mots et sujets interdits", type: "texte_long", aide: "Un mot ou un sujet par ligne." },
  { cle: "date_livraison", libelle: "Date de livraison", type: "date" },
];
