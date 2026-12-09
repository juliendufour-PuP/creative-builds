#!/usr/bin/env bash
# Envoie Creative Builds sur le VPS (~/creative-builds) et reconstruit le conteneur.
# Ne touche ni à .env, ni à emails-autorises.txt, ni à la base (les migrations se lancent à part).
# Usage, depuis ce dossier : bash deployer.sh
set -euo pipefail
cd "$(dirname "$0")"
# On ne déploie que du code enregistré.
if [ -n "$(git status --porcelain)" ]; then echo "Modifications non enregistrées : commit avant de déployer." >&2; exit 1; fi
if git remote get-url origin >/dev/null 2>&1; then git push -q; fi
COPYFILE_DISABLE=1 tar -czf - --exclude=node_modules --exclude=.env --exclude='*.test.ts' --exclude='_essais.ts' --exclude='base-locale.ts' --exclude=.donnees \
  package.json package-lock.json Dockerfile docker-compose.yml serveur web migrations outils \
  | ssh vps-wp 'mkdir -p ~/creative-builds && cd ~/creative-builds && tar -xzf - && docker compose up -d --build app && sleep 6 && docker compose ps app --format "{{.Status}}" && curl -fsS http://127.0.0.1:8096/api/sante'
echo
