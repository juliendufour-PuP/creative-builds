#!/bin/bash
# Lance Creative Builds sur ce poste (macOS) et l'ouvre dans le navigateur.
# Fermer cette fenêtre du Terminal arrête l'application.
set -u
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
PORT=4527
ADRESSE="http://127.0.0.1:$PORT/"
# Le Terminal ouvert par un double clic ne lit pas toujours le PATH de l'utilisateur.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:$PATH"

ouvert() { curl -fsS --max-time 2 "${ADRESSE}api/sante" 2>/dev/null | grep -q '"ok":true'; }

if ouvert; then
  open "$ADRESSE"
  echo "Creative Builds tourne déjà : ouvert dans le navigateur."
  exit 0
fi
if ! command -v node >/dev/null 2>&1 || [ ! -d "$RACINE/node_modules" ]; then
  echo "Creative Builds n'est pas installé. Lancez d'abord « Installer Creative Builds.command »."
  read -r -p "Appuyez sur Entrée pour fermer"
  exit 1
fi

# Données dans le profil : une nouvelle version de l'application ne les efface pas.
export CB_DONNEES="$HOME/Library/Application Support/CreativeBuilds"
export PORT PORT_IDENTIFIE=aucun CB_UTILISATEUR_LOCAL="$USER"

echo "Démarrage de Creative Builds…"
cd "$RACINE" || exit 1
node serveur/principal.ts &
SERVEUR=$!
trap 'kill $SERVEUR 2>/dev/null' EXIT INT TERM HUP

for _ in $(seq 1 60); do
  sleep 0.5
  kill -0 $SERVEUR 2>/dev/null || break
  if ouvert; then
    open "$ADRESSE"
    echo ""
    echo "Creative Builds est ouvert dans votre navigateur : $ADRESSE"
    echo "Gardez cette fenêtre ouverte pendant que vous travaillez. La fermer arrête l'application."
    wait $SERVEUR
    exit 0
  fi
done
echo "Creative Builds n'a pas démarré. Le port $PORT est peut-être pris par un autre programme."
read -r -p "Appuyez sur Entrée pour fermer"
exit 1
