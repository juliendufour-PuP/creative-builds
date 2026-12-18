-- Toutes les vidéos créées pour un hook (rendues par HyperFrames ou déposées), versions comprises :
-- une nouvelle version ne remplace plus l'ancienne, le tableau blanc les montre toutes.
-- creative.motions garde la vidéo en cours du hook (son fichier) et l'état de la production.
CREATE TABLE creative.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement uuid NOT NULL,
  concept smallint NOT NULL,
  hook smallint NOT NULL,
  fichier text NOT NULL,
  source text NOT NULL DEFAULT 'hyperframes' CHECK (source IN ('hyperframes', 'depot')),
  nom_depot text CHECK (length(nom_depot) <= 200),
  scenario jsonb,
  consigne text NOT NULL DEFAULT '' CHECK (length(consigne) <= 500),
  cree_le timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (lancement, concept, hook) REFERENCES creative.hooks (lancement, concept, rang) ON DELETE CASCADE
);
CREATE INDEX videos_hook ON creative.videos (lancement, concept, hook, cree_le);

GRANT SELECT, INSERT, UPDATE, DELETE ON creative.videos TO creative_builds;

-- Les vidéos en cours deviennent la première version connue de chaque hook.
INSERT INTO creative.videos (lancement, concept, hook, fichier, source, nom_depot, scenario, consigne, cree_le)
  SELECT lancement, concept, hook, fichier, source, nom_depot, scenario, consigne, modifie_le
  FROM creative.motions WHERE etat = 'pret' AND fichier IS NOT NULL;

INSERT INTO creative.schema_migrations (version) VALUES ('010_videos');
