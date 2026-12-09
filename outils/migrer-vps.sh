#!/usr/bin/env bash
# Applique sur le VPS les migrations manquantes, par psql dans le conteneur supabase-db (rôle postgres).
# Chaque migration passe dans une transaction et inscrit elle-même sa version.
# Usage, depuis le dossier du projet : bash outils/migrer-vps.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL='docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 -q'
faites=$(ssh vps-wp "$PSQL -At -c \"SELECT CASE WHEN to_regclass('creative.schema_migrations') IS NULL THEN '' ELSE (SELECT coalesce(string_agg(version, ' '), '') FROM creative.schema_migrations) END\"")
for fichier in migrations/*.sql; do
  version=$(basename "$fichier" .sql)
  case " $faites " in *" $version "*) continue ;; esac
  ssh vps-wp "$PSQL --single-transaction" < "$fichier"
  echo "Appliquée : $version"
done
echo "Base à jour."
