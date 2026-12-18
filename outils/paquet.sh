#!/bin/bash
# Fabrique le paquet à partager aux créateurs (Drive) : un zip de la dernière version enregistrée dans git,
# sans les fichiers de développement (voir export-ignore dans .gitattributes).
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -n "$(git status --porcelain -- serveur web migrations installation package.json package-lock.json)" ]; then
  echo "Des modifications ne sont pas enregistrées dans git : le paquet serait différent de ce que vous voyez." >&2
  exit 1
fi
mkdir -p dist
nom="dist/Creative Builds - $(date +%Y-%m-%d) - $(git rev-parse --short HEAD).zip"
git archive --format=zip --prefix=creative-builds/ -o "$nom" HEAD
echo "Paquet prêt : $nom"
