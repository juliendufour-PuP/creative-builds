-- Référentiel des hooks (ticket 13) : typologies de concept, typologies de hook et tableau qui les relie.
-- Tenu par Mélissa dans un artefact claude.ai, téléchargé puis importé ici. Une seule ligne : le dernier import.
-- Le contenu est rangé tel quel (JSON contrôlé à l'import) : il se remplace d'un bloc, sans état intermédiaire.
CREATE TABLE creative.referentiel (
  unique_ligne boolean PRIMARY KEY DEFAULT true CHECK (unique_ligne),
  contenu jsonb NOT NULL,
  -- Date de la dernière modification dans l'artefact (peut manquer).
  modifie_le timestamptz,
  importe_le timestamptz NOT NULL DEFAULT now(),
  importe_par text NOT NULL
);

GRANT SELECT, INSERT, UPDATE ON creative.referentiel TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('006_referentiel');
