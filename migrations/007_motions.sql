-- Vidéos de motion design (HyperFrames), une par couple concept + hook validé.
-- Essai du 18/12/2026 : remplace provisoirement les images de référence et les vidéos FLORA.
CREATE TABLE creative.motions (
  lancement uuid NOT NULL,
  concept smallint NOT NULL,
  hook smallint NOT NULL,
  -- en_attente → scenario (Claude écrit le scénario) → rendu (HyperFrames) → pret, ou echec.
  etat text NOT NULL DEFAULT 'en_attente' CHECK (etat IN ('en_attente', 'scenario', 'rendu', 'pret', 'echec')),
  consigne text NOT NULL DEFAULT '' CHECK (length(consigne) <= 500),
  scenario jsonb,
  -- Chemin relatif au dossier du lancement, par exemple « motion/c1-h2-1734520000000.mp4 ».
  fichier text,
  message text NOT NULL DEFAULT '',
  essais integer NOT NULL DEFAULT 0,
  duree_ms integer,
  modifie_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lancement, concept, hook),
  FOREIGN KEY (lancement, concept, hook) REFERENCES creative.hooks (lancement, concept, rang) ON DELETE CASCADE
);

GRANT SELECT, INSERT, UPDATE, DELETE ON creative.motions TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('007_motions');
