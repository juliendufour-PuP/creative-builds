# Creative Builds

Application interne PumpUp : production de packs de 27 assets publicitaires par levier (3 concepts × 3 hooks × 3 placements).

- Spécification : [docs/SPEC.md](docs/SPEC.md)
- Tickets de la version 1 : `.scratch/creative-builds-v1/issues/` (12 tickets, numérotés dans l'ordre des dépendances)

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
