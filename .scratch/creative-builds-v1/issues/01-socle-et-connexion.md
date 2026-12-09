# 01 : Socle et connexion

**À construire :** Un créateur autorisé ouvre l'application et arrive sur une page d'accueil vide. L'application tourne en local et sur le VPS, sur le même socle que QG SEO : serveur Node en TypeScript, schéma dédié dans le Supabase du VPS, connexion Google par proxy avec liste d'adresses autorisées, déploiement par script.

**Bloqué par :** Aucun (peut démarrer tout de suite)

**Statut :** en cours (déployé sur le VPS par tunnel le 09/12/2026 ; reste l'accès public)

- [x] L'application démarre en local avec une seule commande et répond sur une page d'accueil
- [ ] Sur le VPS, la page n'est accessible qu'après connexion Google avec une adresse autorisée
- [ ] Une adresse non autorisée est refusée, et aucune route ne répond sans connexion
- [x] Le schéma de base dédié existe et se crée par migration
- [x] Un test d'API vérifie l'accueil et le refus d'accès, avec le lanceur de tests de Node
- [x] Les secrets sont lus dans le fichier d'environnement du VPS et ne figurent pas dans le dépôt
- [x] Le script de déploiement est documenté dans le README

## État au 09/12/2026

- Fait et vérifié en local : serveur, page d'accueil, tests d'API, refus de toute route sans identité sur le port identifié.
- Fait et vérifié sur le VPS : migrations 001 à 004 appliquées (`outils/migrer-vps.sh`), rôle `creative_builds` avec mot de passe généré sur place, `.env`, conteneur en bonne santé sur le port local 8096, création d'un lancement et dépôt d'un fichier (données d'essai retirées). Accès par tunnel SSH seulement.
- Accès : toutes les adresses @pumpup.fr (décision de Julien), côté proxy et côté application. Le proxy n'a encore jamais été démarré : les deux critères sur la connexion Google restent à vérifier.
- Sous-domaine `studio.preprod-lab.com` créé par Julien et renseigné dans le `.env` du VPS, avec le secret de cookie.
- Reste : identifiant et secret du client OAuth Google dans le `.env` du VPS (adresse de retour `https://studio.preprod-lab.com/oauth2/callback`), puis `COMPOSE_PROFILES=public`.
