-- Vidéo d'un hook faite hors de l'application (Veo, montage…) et déposée par le créateur.
-- source : « hyperframes » (rendue sur le poste) ou « depot » (fichier déposé) ; nom_depot : nom du fichier d'origine.
ALTER TABLE creative.motions ADD COLUMN source text NOT NULL DEFAULT 'hyperframes' CHECK (source IN ('hyperframes', 'depot'));
ALTER TABLE creative.motions ADD COLUMN nom_depot text CHECK (length(nom_depot) <= 200);

INSERT INTO creative.schema_migrations (version) VALUES ('009_motions_depot');
