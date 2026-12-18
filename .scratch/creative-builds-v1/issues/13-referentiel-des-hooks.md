# 13. Référentiel des hooks

Statut : fait le 18/12/2026 (demande de Julien : « Oui, ticket 13 »).

## Pourquoi

Les hooks proposés dépendent de la typologie du concept. Mélissa décide quels hooks vont avec quelle typologie, dans un tableau à double entrée (typologies de concept en lignes, typologies de hook en colonnes). Julien a choisi qu'elle le tienne dans un artefact claude.ai.

## Ce qui est fait

- [x] Artefact « Référentiel des hooks » (https://claude.ai/artifact/UCJpYngLTRa5YaGsjvNbDc), source dans `referentiel/artefact.html` : tableau (Hook 1, 2, 3, autorisé à la place, non proposé), listes des typologies de concept et de hook modifiables, bouton « Télécharger pour Creative Builds ». Lecture pour tous, écriture réservée aux éditeurs.
- [x] Contenu de départ : 26 typologies de hook tirées de la grille de formules d'accroche (veille du 12/12/2026), 8 typologies de concept d'exemple. À trier par Mélissa.
- [x] Appli : page « Référentiel », import du fichier téléchargé (`POST /api/referentiel`), lecture (`GET /api/referentiel`), référentiel de départ livré avec l'appli tant que rien n'est importé, refus d'un fichier plus ancien que celui déjà importé.
- [x] Tests (6), essai dans le navigateur.

## Pourquoi un fichier et pas une lecture directe

L'appli locale ne peut pas lire un artefact claude.ai : il faut être connecté à claude.ai, et les conditions d'Anthropic interdisent à une appli de recueillir ou de garder des jetons de session claude.ai. Piste à essayer plus tard : faire lire le référentiel par le Claude Code du poste (le connecteur des artefacts n'existe pas dans Claude Code, vérifié le 18/12 ; seul « Claude Docs » y est).

## Reste

- Partager l'artefact avec Mélissa (éditrice) et l'organisation (lecture) depuis claude.ai : à faire par Julien.
- Ticket 14 : schéma interactif qui se sert du référentiel.
