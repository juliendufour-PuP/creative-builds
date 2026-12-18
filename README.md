# Creative Builds

Application interne PumpUp : production de packs de 27 assets publicitaires par levier (3 concepts × 3 hooks × 3 placements).

- Spécification : [docs/SPEC.md](docs/SPEC.md)
- Tickets de la version 1 : `.scratch/creative-builds-v1/issues/` (12 tickets, numérotés dans l'ordre des dépendances)

## Installer sur le poste d'un créateur

Pour tester Creative Builds sans rien déployer : chaque créateur l'installe sur son poste et la rédaction passe par son propre compte Claude.

1. Récupérer le paquet (`Creative Builds - <date> - <version>.zip`, fabriqué par `bash outils/paquet.sh` et partagé sur le Drive) et le dézipper où l'on veut, par exemple dans Documents.
2. Windows : double-cliquer sur `Installer Creative Builds.cmd`. Mac : clic droit sur `Installer Creative Builds.command`, puis « Ouvrir » (macOS bloque un double clic sur un script téléchargé).
3. L'installateur vérifie Node.js 24, Claude Code et la connexion à Claude, propose d'installer ce qui manque (rien sans accord), installe les dépendances et, sous Windows, pose un raccourci « Creative Builds » sur le bureau.
4. Ensuite, lancer `Creative Builds.cmd` (ou le raccourci) ou `Creative Builds.command` : l'application s'ouvre dans le navigateur sur http://127.0.0.1:4527. Fermer la fenêtre l'arrête.

Les lancements sont rangés dans le profil (`%LOCALAPPDATA%\CreativeBuilds` sous Windows, `~/Library/Application Support/CreativeBuilds` sur Mac) : remplacer le dossier de l'application par une nouvelle version ne les efface pas.

Pour passer un lancement à un collègue : bouton « Exporter » sur le lancement (un fichier `.json` avec les réglages, les pièces du client et les concepts), puis « Importer un lancement » sur la liste chez le collègue. Le budget déjà dépensé ne suit pas.

## Référentiel des hooks

Pour chaque typologie de concept, le référentiel dit quels hooks sont proposés en Hook 1, 2 et 3, et ceux que le créateur peut prendre à la place. Mélissa le tient dans l'artefact claude.ai « Référentiel des hooks » (source : `referentiel/artefact.html`, lien dans `serveur/referentiel.ts`). Chaque créateur clique sur « Télécharger pour Creative Builds » dans l'artefact, puis importe le fichier dans la page « Référentiel » de l'appli. Sans import, l'appli utilise `serveur/referentiel-depart.json`.

Pour modifier la page de l'artefact : éditer `referentiel/artefact.html`, puis la republier sur le même artefact. Les données (typologies et tableau) restent dans la base de l'artefact.

## Vidéos motion design (essai HyperFrames)

Une fois les concepts et les hooks validés, la page du lancement propose « Générer les 9 vidéos » : Claude écrit le scénario de chaque vidéo, HyperFrames la rend en MP4 sur le poste. Il faut FFmpeg sur le poste : l'installateur propose de l'ajouter (Windows : `winget install --id Gyan.FFmpeg -e` ; Mac : `brew install ffmpeg`) ; HyperFrames lui-même est installé par `npm install` et télécharge Chrome au premier rendu. Détails dans `docs/SPEC.md`, section Génération.

## Essai de bout en bout

L'agent `testeur-creative-builds` (dans `_claude-commun/agents/`) joue une créatrice qui utilise l'application du setup client jusqu'aux vidéos, dans un vrai navigateur (Playwright), avec le client fictif de `essais/parcours-createur/`. Il démarre sa propre instance sur le port 4530 avec des données neuves et écrit son rapport dans `essais/rapports/` (non versionné).

## En local

Node 24 ou plus récent.

```bash
npm install
npm start
```

L'application répond sur http://127.0.0.1:8080. Sans `DATABASE_URL`, elle utilise une base PostgreSQL embarquée (PGlite) rangée dans `.donnees/`, et applique les migrations au démarrage. Supprimer `.donnees/` remet la base de développement à zéro.

```bash
npm test
```

### Rédaction des concepts et des hooks

Elle passe par le Claude Code installé sur le poste, connecté avec le compte Claude de la personne qui utilise l'application (abonnement Pro, Max, Team ou Enterprise). Aucune clé d'API n'est utilisée ni stockée ; une variable `ANTHROPIC_API_KEY` présente sur le poste est retirée de l'appel pour ne pas facturer à l'usage.

1. Installer Claude Code, puis lancer `claude` une fois et se connecter avec `/login`.
2. `npm start` : l'écran du lancement indique si Claude Code est prêt.

Réglages facultatifs : `CB_MODELE_REDACTION` (par défaut `opus`), `CB_CLAUDE` (chemin du programme s'il n'est pas trouvé dans le PATH), `CB_REDACTION=aucune` pour couper la rédaction.

Sur le VPS, la rédaction est coupée (`CB_REDACTION: aucune` dans `docker-compose.yml`) : les conditions d'Anthropic interdisent de faire passer les demandes de plusieurs personnes par l'abonnement d'une seule. Elle n'est de toute façon jamais branchée sur le port identifié par Google.

## Structure

- `serveur/` : application et routes (`application.ts`), lancements (`lancements.ts`), grille des 27 (`grille.ts`), configuration des leviers (`leviers.ts`), accès à la base (`base.ts`, `base-locale.ts` pour le développement), migrations (`migrations.ts`), démarrage (`principal.ts`), tests (`*.test.ts`, sur une base embarquée en mémoire).
- `web/` : interface, servie telle quelle.
- `migrations/` : fichiers SQL du schéma `creative`, appliqués par `npm run migrer`.
- `outils/` : scripts d'exploitation.

## Accès

- Port 8080, « local » : poste de développement ou tunnel SSH. Les en-têtes d'identité n'y sont pas crus.
- Port 8081, « google » : joint seulement par le proxy de connexion Google. Sans adresse transmise, rien ne répond. Ce port ne doit jamais être publié.
- Toutes les adresses @pumpup.fr peuvent se connecter (réglé dans `docker-compose.yml`, côté proxy et côté application).

## Sur le VPS

Même montage que QG SEO. En ligne sur https://studio.preprod-lab.com, derrière connexion Google.

1. Créer `~/creative-builds/.env` à partir de `.env.exemple`. Les secrets se créent sur le VPS et ne sont jamais copiés depuis le poste.
2. Appliquer les migrations : `bash outils/migrer-vps.sh` (depuis le poste ; passe par `psql` dans le conteneur `supabase-db`, sans mot de passe à manipuler). Puis donner au rôle `creative_builds` son mot de passe et le droit de connexion (voir `migrations/002_role.sql`).
3. Vérifier que le port 8096 est libre, puis déployer depuis le poste : `bash deployer.sh` (le code doit être enregistré dans git).
4. Accès par tunnel : `ssh -N -L 8096:127.0.0.1:8096 vps-wp`, puis http://127.0.0.1:8096.
5. Accès public : déclarer le sous-domaine dans le DNS et dans la console Google (URL de retour `/oauth2/callback`), renseigner `CB_DOMAINE` et les identifiants Google dans `.env`, puis `COMPOSE_PROFILES=public`.
