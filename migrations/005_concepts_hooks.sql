-- Concepts et hooks d'un lancement (ticket 06).
-- Un concept = une motivation d'achat, le frein qu'elle lève et le bénéfice qu'elle promet. Trois par lancement, trois hooks par concept.
CREATE TABLE creative.concepts (
  lancement uuid NOT NULL REFERENCES creative.lancements (id) ON DELETE CASCADE,
  rang smallint NOT NULL CHECK (rang BETWEEN 1 AND 9),
  motivation text NOT NULL CHECK (length(motivation) <= 200),
  frein text NOT NULL CHECK (length(frein) <= 500),
  benefice text NOT NULL CHECK (length(benefice) <= 500),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  -- « claude-code », « faux »… ou « main » après une correction du créateur.
  origine text NOT NULL,
  modifie_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lancement, rang)
);

CREATE TABLE creative.hooks (
  lancement uuid NOT NULL,
  concept smallint NOT NULL,
  rang smallint NOT NULL CHECK (rang BETWEEN 1 AND 9),
  texte text NOT NULL CHECK (length(texte) <= 300),
  origine text NOT NULL,
  modifie_le timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (lancement, concept, rang),
  FOREIGN KEY (lancement, concept) REFERENCES creative.concepts (lancement, rang) ON DELETE CASCADE
);

GRANT SELECT, INSERT, UPDATE, DELETE ON creative.concepts TO creative_builds;
GRANT SELECT, INSERT, UPDATE, DELETE ON creative.hooks TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('005_concepts_hooks');
