-- Lancements : une production complète pour un client, un levier et un produit.
CREATE TABLE creative.lancements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client text NOT NULL CHECK (length(btrim(client)) BETWEEN 1 AND 120),
  levier text NOT NULL CHECK (levier IN ('sma')),
  produit text NOT NULL CHECK (length(btrim(produit)) BETWEEN 1 AND 500),
  objectif text NOT NULL CHECK (length(btrim(objectif)) BETWEEN 1 AND 500),
  recommandation text NOT NULL DEFAULT '' CHECK (length(recommandation) <= 20000),
  -- Contraintes libres (cible, ton, mentions, interdits, date de livraison…) : extensible sans migration.
  contraintes jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Répartition vidéos / statiques : nombre de vidéos, puis corrections à la main par emplacement.
  nb_videos smallint NOT NULL DEFAULT 13 CHECK (nb_videos BETWEEN 0 AND 27),
  corrections jsonb NOT NULL DEFAULT '{}'::jsonb,
  agence text NOT NULL DEFAULT 'PumpUp',
  etat text NOT NULL DEFAULT 'brouillon' CHECK (etat IN (
    'brouillon', 'concepts_proposes', 'concepts_valides', 'references_proposees',
    'references_validees', 'declinaison', 'relecture', 'valise_prete', 'attente_accord')),
  auteur text NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  modifie_le timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX lancements_modifie_le ON creative.lancements (modifie_le DESC);

GRANT SELECT, INSERT, UPDATE ON creative.lancements TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('003_lancements');
