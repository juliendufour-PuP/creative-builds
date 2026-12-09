-- Budget (plafond, générations, accords), pièces du client et marque lue sur le site.
ALTER TABLE creative.lancements
  ADD COLUMN plafond double precision NOT NULL DEFAULT 75 CHECK (plafond > 0 AND plafond <= 10000),
  ADD COLUMN attente_accord boolean NOT NULL DEFAULT false,
  -- Résumé de marque et palette : lus sur le site, puis corrigés par le créateur.
  ADD COLUMN marque jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Une ligne par appel payant à un fournisseur. La clé d'idempotence empêche de compter deux fois une même demande.
CREATE TABLE creative.generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement uuid NOT NULL REFERENCES creative.lancements (id) ON DELETE CASCADE,
  objet text NOT NULL,
  fournisseur text NOT NULL,
  modele text NOT NULL,
  cout_estime double precision NOT NULL CHECK (cout_estime >= 0),
  cout_reel double precision CHECK (cout_reel >= 0),
  etat text NOT NULL DEFAULT 'en_cours' CHECK (etat IN ('en_cours', 'faite', 'echec')),
  cle_idempotence text NOT NULL UNIQUE,
  cree_le timestamptz NOT NULL DEFAULT now(),
  terminee_le timestamptz
);
CREATE INDEX generations_lancement ON creative.generations (lancement);

-- Accords donnés pour dépasser un plafond : qui, quand, de combien à combien.
CREATE TABLE creative.accords (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement uuid NOT NULL REFERENCES creative.lancements (id) ON DELETE CASCADE,
  par text NOT NULL,
  ancien_plafond double precision NOT NULL,
  nouveau_plafond double precision NOT NULL,
  accorde_le timestamptz NOT NULL DEFAULT now()
);

-- Pièces du client : un lien ou un fichier, jamais les deux.
CREATE TABLE creative.pieces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lancement uuid NOT NULL REFERENCES creative.lancements (id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('site', 'reseau_social', 'contenu', 'logo', 'charte', 'capture')),
  url text,
  fichier text,
  nom text NOT NULL DEFAULT '',
  mime text,
  taille integer,
  ajoutee_par text NOT NULL,
  cree_le timestamptz NOT NULL DEFAULT now(),
  CHECK ((url IS NULL) <> (fichier IS NULL))
);
CREATE INDEX pieces_lancement ON creative.pieces (lancement);

GRANT SELECT, INSERT, UPDATE ON creative.generations TO creative_builds;
GRANT SELECT, INSERT ON creative.accords TO creative_builds;
GRANT SELECT, INSERT, DELETE ON creative.pieces TO creative_builds;

INSERT INTO creative.schema_migrations (version) VALUES ('004_budget_pieces_marque');
