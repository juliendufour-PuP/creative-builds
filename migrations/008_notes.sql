-- Notes du tableau blanc d'un lancement : post-it libres, posés et déplacés par le créateur.
CREATE TABLE creative.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement uuid NOT NULL REFERENCES creative.lancements (id) ON DELETE CASCADE,
  texte text NOT NULL DEFAULT '' CHECK (length(texte) <= 1000),
  -- Position du coin haut gauche, en pixels du tableau (avant zoom).
  x real NOT NULL CHECK (x BETWEEN -20000 AND 20000),
  y real NOT NULL CHECK (y BETWEEN -20000 AND 20000),
  couleur text NOT NULL DEFAULT 'citron' CHECK (couleur IN ('citron', 'menthe', 'rose', 'ciel')),
  auteur text NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  modifie_le timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notes_lancement ON creative.notes (lancement);

GRANT SELECT, INSERT, UPDATE, DELETE ON creative.notes TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('008_notes');
