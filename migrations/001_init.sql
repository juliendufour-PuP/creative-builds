-- Creative Builds : schéma dédié dans le Supabase du VPS.
CREATE SCHEMA IF NOT EXISTS creative;

CREATE TABLE creative.schema_migrations (
  version text PRIMARY KEY,
  appliquee_le timestamptz NOT NULL DEFAULT now()
);

INSERT INTO creative.schema_migrations (version) VALUES ('001_init');
