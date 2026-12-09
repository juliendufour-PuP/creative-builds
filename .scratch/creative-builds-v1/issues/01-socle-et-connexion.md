# 01 : Socle et connexion

**À construire :** Un créateur autorisé ouvre l'application et arrive sur une page d'accueil vide. L'application tourne en local et sur le VPS, sur le même socle que QG SEO : serveur Node en TypeScript, schéma dédié dans le Supabase du VPS, connexion Google par proxy avec liste d'adresses autorisées, déploiement par script.

**Bloqué par :** Aucun (peut démarrer tout de suite)

**Statut :** en cours (partie locale faite le 09/12/2026 ; reste le VPS)

- [x] L'application démarre en local avec une seule commande et répond sur une page d'accueil
- [ ] Sur le VPS, la page n'est accessible qu'après connexion Google avec une adresse autorisée
- [ ] Une adresse non autorisée est refusée, et aucune route ne répond sans connexion
- [ ] Le schéma de base dédié existe et se crée par migration
- [x] Un test d'API vérifie l'accueil et le refus d'accès, avec le lanceur de tests de Node
- [x] Les secrets sont lus dans le fichier d'environnement du VPS et ne figurent pas dans le dépôt
- [x] Le script de déploiement est documenté dans le README

## État au 09/12/2026

- Fait et vérifié en local : serveur, page d'accueil, 12 tests d'API, refus de toute route sans identité sur le port identifié.
- Écrit mais pas encore exécuté : les deux migrations et leur lanceur (pas de PostgreSQL disponible sur le poste), le Dockerfile, le compose et le script de déploiement.
- Reste, avec l'accord de Julien : port libre sur le VPS, fichier d'environnement et adresses autorisées, migrations, déploiement, sous-domaine et console Google.
