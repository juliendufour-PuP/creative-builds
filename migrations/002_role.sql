-- Creative Builds : rôle d'exécution « creative_builds ».
-- Le mot de passe et le droit de connexion sont donnés hors migration, sur le VPS :
--   ALTER ROLE creative_builds LOGIN PASSWORD '...';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creative_builds') THEN
    CREATE ROLE creative_builds NOLOGIN NOINHERIT;
  END IF;
END;
$$;

GRANT USAGE ON SCHEMA creative TO creative_builds;
GRANT SELECT ON creative.schema_migrations TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('002_role');
