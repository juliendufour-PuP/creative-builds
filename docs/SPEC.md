# Creative Builds, version 1 : spécification

Rédigée le 09/12/2026 à partir du cadrage mené avec Julien les 08 et 09/12/2026 (skills `grilling` puis `to-spec` de mattpocock/skills). Contexte métier et historique des décisions, dans le coffre : `ClaudeBrain/02 - CLIENTS/PumpUp/Missions/PumpUp - Creative AI et Creative Builds.md`.

## Vocabulaire

| Terme | Sens |
|---|---|
| Créateur | La personne de l'agence qui produit les contenus avec l'outil |
| Levier | Le canal de diffusion : SMA, SEA, SMO ou SEO |
| Lancement | Une production complète pour un client, un levier et un produit |
| Recommandation | Le texte rendu par Creative Intelligence, collé tel quel par le créateur |
| Concept | Une idée créative portée par une seule motivation d'achat, complétée par le frein qu'elle lève et le bénéfice qu'elle promet. Trois par lancement |
| Hook | L'accroche d'un concept. Trois par concept, donc neuf par lancement |
| Placement | L'emplacement de diffusion sur le levier. Trois par levier |
| Asset | Un fichier livrable, vidéo ou statique, pour un concept, un hook et un placement. Vingt-sept par lancement |
| Image de référence | L'image validée d'un couple concept + hook, dont découlent ses trois assets |
| Texte d'annonce | Le texte qui accompagne un asset. Il n'est pas compté dans les vingt-sept |
| Valise | Le dossier final d'un lancement, qui réunit les assets validés et leur tableau récapitulatif |
| Plafond | Le montant maximal de génération autorisé pour un lancement |

## Problème

Les créateurs de l'agence doivent remplacer les visuels faibles d'un client par des contenus construits sur ses motivations d'achat. L'offre vendue est un pack de 27 assets par levier. Produire ce pack à la main demande d'enchaîner l'analyse du client, l'idéation, la génération d'images et de vidéos, la mise au format de chaque placement, la rédaction des textes et le rangement des fichiers. C'est long, peu reproductible d'un créateur à l'autre, et le coût de génération n'est pas maîtrisé.

## Solution

Creative Builds est une application web interne. Le créateur y décrit un lancement, fournit les éléments du client et colle la recommandation de Creative Intelligence. L'outil propose trois concepts et neuf hooks, puis neuf images de référence, puis décline les vingt-sept assets avec leurs textes d'annonce. Le créateur valide à chaque étape, corrige ce qui doit l'être, et télécharge la valise terminée.

La version 1 livre un seul workflow, le SMA (publicités Meta). Les workflows SEA, SMO et SEO suivront sur la même structure.

## Récits utilisateur

### Accès

1. En tant que créateur, je veux me connecter avec mon compte Google @pumpup.fr, afin de ne pas gérer un mot de passe de plus.
2. En tant que responsable de l'outil, je veux que seules les adresses autorisées accèdent à l'application, afin que les contenus des clients restent internes.
3. En tant que créateur, je veux voir la liste de mes lancements avec leur état, afin de reprendre un travail en cours.
4. En tant que créateur, je veux voir les lancements de mes collègues, afin de m'en inspirer ou de prendre le relais.

### Création d'un lancement

5. En tant que créateur, je veux créer un lancement en indiquant le client, le levier et le produit, afin de cadrer la production sur une seule idée produit.
6. En tant que créateur, je veux coller la recommandation de Creative Intelligence dans un champ libre, afin que les concepts en tiennent compte.
7. En tant que créateur, je veux saisir l'adresse du site du client (obligatoire), afin que l'outil s'appuie sur son offre et son ton réels.
8. En tant que créateur, je veux que l'outil lise seul le site du client (textes, images, couleurs), afin de ne pas tout recopier.
9. En tant que créateur, je veux ajouter les liens des réseaux sociaux du client et des captures de ses publications (optionnel), afin que l'outil connaisse ce qu'il publie déjà.
10. En tant que créateur, je veux déposer les contenus existants du client en fichiers et en liens, afin de donner une base à la création.
11. En tant que créateur, je veux déposer le logo du client (obligatoire), afin qu'il figure sur les assets.
12. En tant que créateur, je veux déposer la charte graphique quand elle existe (optionnel), afin que les assets la respectent.
13. En tant que créateur, je veux que l'outil déduise une palette et un style du site et des contenus quand il n'y a pas de charte, afin de rester cohérent avec la marque.
14. En tant que créateur, je veux corriger la palette déduite avant de lancer, afin d'éviter une erreur de couleur sur les 27 assets.
15. En tant que créateur, je veux indiquer l'objectif de campagne (obligatoire), afin que les concepts servent le bon but.
16. En tant que créateur, je veux préciser la cible, le ton, les mentions obligatoires, les mots et sujets interdits et la date de livraison (optionnels), afin de respecter les contraintes du client.
17. En tant que créateur, je veux régler la proportion de vidéos et de statiques, à 13 vidéos et 14 statiques par défaut, afin d'adapter le pack au client.
18. En tant que créateur, je veux voir la répartition proposée par placement et la modifier, afin de décider où vont les vidéos.
19. En tant que créateur, je veux enregistrer un lancement en brouillon, afin de le compléter plus tard.

### Aperçu du workflow

54. En tant que créateur, je veux voir dès le réglage du lancement un schéma du workflow (produit → 3 concepts → 9 hooks → 27 assets par placement), afin de comprendre ce qui va être produit avant de lancer.
55. En tant que créateur, je veux que ce schéma soit d'abord filaire, avec des emplacements vides, afin de visualiser le pack sans rien dépenser.
56. En tant que créateur, je veux que le schéma distingue les vidéos des statiques et se mette à jour quand je change la proportion, afin de voir l'effet de mon réglage.
57. En tant que créateur, je veux que les emplacements du schéma se remplissent à mesure que les concepts, les hooks, les images de référence et les assets sont produits, afin de suivre l'avancement au même endroit.
58. En tant que créateur, je veux cliquer sur un élément du schéma pour le relire, le corriger ou le régénérer, afin de ne pas changer d'écran.

### Concepts et hooks

20. En tant que créateur, je veux que l'outil propose trois concepts, chacun décrit par une motivation d'achat distincte, le frein qu'il lève et le bénéfice qu'il promet, afin de couvrir plusieurs raisons d'acheter.
21. En tant que créateur, je veux que chaque concept ait trois hooks écrits pour sa motivation, afin d'obtenir neuf accroches différentes.
22. En tant que créateur, je veux modifier le texte d'un concept ou d'un hook, afin de l'ajuster sans tout régénérer.
23. En tant que créateur, je veux redemander un concept ou un hook précis, afin de remplacer une proposition faible.
24. En tant que créateur, je veux valider les trois concepts et les neuf hooks avant toute génération d'image, afin de ne pas dépenser sur une mauvaise direction.

### Images de référence

25. En tant que créateur, je veux une image de référence par couple concept + hook, soit neuf, afin de juger la direction visuelle avant la déclinaison.
26. En tant que créateur, je veux régénérer une image de référence, avec une consigne libre si besoin, afin de corriger un visuel raté.
27. En tant que créateur, je veux valider les neuf images de référence avant la déclinaison, afin que seules des images approuvées soient animées.

### Déclinaison des 27 assets

28. En tant que créateur, je veux que chaque image de référence soit déclinée dans les trois placements du levier, afin d'obtenir 27 assets cohérents.
29. En tant que créateur, je veux que les assets SMA soient au format du fil (4:5), des stories (9:16) et des Reels (9:16), afin de les mettre en ligne sans retouche.
30. En tant que créateur, je veux que le hook et le logo soient posés par l'application et non dessinés par le modèle d'image, afin d'éviter les fautes de lettres et les logos déformés.
31. En tant que créateur, je veux que le hook et le logo restent dans les zones de sécurité de chaque placement, afin qu'ils ne soient pas masqués par l'interface de Meta.
32. En tant que créateur, je veux que chaque vidéo soit l'image de référence animée, avec le hook en mouvement et le logo en fin, afin d'avoir des vidéos courtes sans tournage.
33. En tant que créateur, je veux que chaque asset soit accompagné de son texte d'annonce Meta (texte principal, titre, description, bouton d'action), afin de pouvoir créer la publicité directement.
34. En tant que créateur, je veux suivre l'avancement de la génération asset par asset, afin de savoir quand revenir.
35. En tant que créateur, je veux pouvoir fermer la page pendant la génération et retrouver le lancement ensuite, afin de ne pas rester bloqué devant l'écran.

### Relecture

36. En tant que créateur, je veux voir les 27 assets dans une grille concept × hook × placement, afin de repérer vite un trou ou une incohérence.
37. En tant que créateur, je veux régénérer un asset précis, afin de ne pas refaire tout le pack pour un défaut.
38. En tant que créateur, je veux corriger à la main un texte d'annonce, afin de l'ajuster au vocabulaire du client.
39. En tant que créateur, je veux valider chaque asset, afin que rien n'entre dans la valise sans mon accord.
40. En tant que créateur, je veux être averti si un texte contient un mot interdit ou oublie une mention obligatoire, afin de respecter les contraintes saisies.

### Coût

41. En tant que créateur, je veux voir le coût estimé avant chaque étape payante, afin de décider en connaissance de cause.
42. En tant que créateur, je veux voir le coût déjà dépensé sur le lancement, afin de savoir ce qu'il me reste.
43. En tant que responsable de l'outil, je veux un plafond de 75 $ par lancement, modifiable, afin de borner la dépense.
44. En tant que créateur, je veux que la génération s'arrête au plafond et me demande un accord explicite pour continuer, afin de ne pas dépasser sans le savoir.
45. En tant que responsable de l'outil, je veux le coût réel de chaque lancement, afin de vérifier la rentabilité de l'offre.

### Valise

46. En tant que créateur, je veux que les assets validés soient rangés dans une valise nommée « Valise - Client - Levier - Date », afin de retrouver une livraison.
47. En tant que créateur, je veux un sous-dossier par concept dans la valise, afin que le client lise le pack par motivation.
48. En tant que créateur, je veux un tableau récapitulatif des 27 assets (concept, motivation, hook, placement, type, fichier, texte d'annonce), afin de mettre les publicités en ligne sans chercher.
49. En tant que créateur, je veux télécharger la valise en un fichier ZIP, afin de la transmettre moi-même au client.
50. En tant que créateur, je veux consulter une valise terminée dans l'application, afin de la retrouver plus tard.

### Incidents

51. En tant que créateur, je veux qu'une génération échouée soit signalée sur l'asset concerné avec un bouton pour réessayer, afin que les autres assets ne soient pas perdus.
52. En tant que créateur, je veux qu'un asset échoué ne me soit pas facturé deux fois lors d'une nouvelle tentative, afin que le coût affiché reste juste.
53. En tant que créateur, je veux être prévenu quand le site du client n'a pas pu être lu, afin de fournir les éléments à la main.

## Décisions d'implémentation

### Socle

- Même socle que QG SEO : serveur Node en TypeScript, base PostgreSQL du Supabase auto-hébergé sur le VPS dans un schéma dédié, connexion Google par proxy d'authentification, ouverte à toutes les adresses @pumpup.fr (décision du 09/12/2026, à la place d'une liste d'adresses nommées), déploiement par script, service derrière Traefik.
- Dossier local : `Projets/Apps/creative-builds` (décision de Julien du 09/12/2026). Dépôt GitHub privé à créer.
- Les secrets (clés FLORA et Claude, accès à la base) sont créés sur le VPS dans le fichier d'environnement. Ils ne figurent ni dans le dépôt ni dans le coffre.

### Modules

- **Lancements** : crée, enregistre et fait avancer un lancement d'une étape à l'autre. Il porte les règles : une étape ne s'ouvre que si la précédente est validée.
- **Grille des 27** : calcule, à partir de la proportion vidéos / statiques et des placements du levier, quel asset est une vidéo et lequel est un statique. Module pur, sans appel externe.
- **Leviers** : décrit chaque levier par configuration : ses trois placements, les dimensions, les zones de sécurité, la forme du texte d'annonce. Ajouter un levier revient à ajouter une configuration.
- **Lecture du client** : lit le site (textes, images, couleurs) et en tire un résumé de marque et une palette. Reçoit aussi les fichiers, les liens et les captures déposés.
- **Rédaction** : produit les concepts, les hooks et les textes d'annonce avec Claude, à partir de la recommandation, du résumé de marque et des contraintes.
- **Génération** : interface unique « générer une image » et « animer une image », avec le fournisseur derrière. FLORA en premier. Le fournisseur se change sans toucher aux autres modules.
- **Composition** : pose le hook et le logo sur l'image dans les zones de sécurité du placement, et ajoute le hook animé et le logo de fin sur la vidéo.
- **Budget** : estime le coût avant une étape, enregistre le coût réel de chaque génération, bloque au plafond.
- **Valise** : range les assets validés, produit le tableau récapitulatif et le ZIP.
- **Schéma du workflow** : vue principale d'un lancement, en arbre de gauche à droite (produit, concepts, hooks, placements), sur le modèle du schéma de Meta « From a single asset to a system of ideas » fourni par Julien le 09/12/2026 et de la présentation en nœuds de FLORA. Filaire au départ, remplie au fil des étapes. Elle remplace la grille de relecture du récit 36. Maquette filaire montrée à Julien le 09/12/2026.

### États d'un lancement

Brouillon → Concepts et hooks proposés → Concepts et hooks validés → Images de référence proposées → Images de référence validées → Déclinaison en cours → Relecture → Valise prête.

Un lancement peut aussi être « En attente d'accord » quand le plafond est atteint. Chaque asset a son propre état : à générer, en cours, à relire, validé, en échec.

### Grille par défaut du SMA

- Placements : fil (4:5), stories (9:16), Reels (9:16).
- À 13 vidéos et 14 statiques : les 9 Reels sont des vidéos, 4 stories sont des vidéos, 5 stories et les 9 fils sont des statiques.
- Quand le créateur change la proportion, les vidéos remplissent d'abord les Reels, puis les stories, puis le fil. Le créateur peut ensuite corriger asset par asset.

### Génération

- Les générations sont longues (jusqu'à plusieurs minutes pour une vidéo). Elles tournent en tâches de fond, dans un service séparé du serveur web, et leur état est enregistré en base. Le créateur peut quitter la page.
- Chaque demande porte une clé d'idempotence, afin qu'une nouvelle tentative ne déclenche pas deux générations facturées.
- Une vidéo n'est lancée que depuis une image de référence validée.
- Modèles de départ chez FLORA : Nano Banana Pro pour les images, Seedance 2.5 image vers vidéo pour les vidéos (5 secondes, 720p, 9:16). Ces choix sont des réglages, pas du code.
- **Essai HyperFrames (18/12/2026, choix de Julien)** : en attendant une clé FLORA ou Higgsfield, l'étape « Vidéos motion design » produit, une fois les concepts et les hooks validés, une vidéo verticale de 9 secondes par hook (9 par lancement). Claude (le Claude Code du poste, modèle Sonnet par défaut, réglage `CB_MODELE_MOTION`) écrit un scénario de trois scènes de texte et un appel à l'action ; la première scène porte le hook validé mot pour mot. Le gabarit `serveur/composition-motion.ts` le met en page aux couleurs de la palette, avec le logo et jusqu'à trois photos du client, dans les zones de sécurité des Reels ; HyperFrames (HeyGen, Apache 2.0, version figée dans `package.json`) le rend en MP4 1080 × 1920 sur le poste, sans frais. Les vidéos se font une à une, en tâche de fond dans le processus de l'application (pas de service séparé à ce stade) ; une vidéo restée en cours à la fermeture est signalée en échec au démarrage suivant. Ni images générées, ni 27 assets, ni textes d'annonce, ni valise : c'est un essai qui ne remplace pas les tickets 08, 10, 11 et 12.
- HyperFrames demande FFmpeg sur le poste (Windows : `winget install --id Gyan.FFmpeg -e` ; Mac : `brew install ffmpeg`) et télécharge Chrome au premier rendu. Les statistiques d'usage de HyperFrames sont coupées (`HYPERFRAMES_NO_TELEMETRY`). Le rendu d'une vidéo prend environ 10 à 25 secondes sur le poste de Julien ; GSAP est chargé depuis jsDelivr au moment du rendu, donc une connexion est nécessaire.
- Rédaction avec Claude Opus 5.5, par le Claude Code installé et connecté sur le poste du créateur, avec son propre abonnement (choix de Julien du 18/12/2026 pour la phase de test). Moteur remplaçable : une clé d'API sur le serveur reste possible ensuite.

### Composition

- Le texte du hook et le logo ne sont jamais demandés au modèle d'image. L'image générée est sans texte.
- Technologie retenue après prototype (ticket 09, `prototypes/composition/README.md`) : le gabarit est mis en page par Satori et dessiné en PNG par resvg, sans navigateur ; pour la vidéo, une image transparente par image de la vidéo (hook animé, logo de fin) est posée par ffmpeg. Raisons : même rendu que Chromium sans écran sur l'exemple, pas de navigateur à installer et à isoler sur le VPS, moins de mémoire (environ 0,6 Go contre 0,9 Go au plus haut), images fixes plus rapides. Le gabarit reste décrit indépendamment du moteur, pour pouvoir passer à Chromium si un effet l'exige.
- Zones de sécurité de Meta (relevées le 09/12/2026) : stories et Reels, 14 % en haut, 35 % en bas, 6 % de chaque côté ; 40 % en bas si un avertissement légal est ajouté ; fil 4:5 sans chiffre officiel (6 % retenus). Elles vivent dans la configuration du levier.
- Les temps et la mémoire n'ont été mesurés que sur un poste, pas sur le VPS : à mesurer au premier déploiement.

### Stockage

- Les fichiers (dépôts du client, images de référence, assets, ZIP) sont stockés sur un volume du VPS, rangés par lancement. Les métadonnées sont en base.
- Aucun fichier n'est servi sans connexion Google.

### Données principales

- **Lancement** : client, levier, produit, recommandation, contraintes, proportion vidéos / statiques, palette, plafond, état, auteur, agence, dates.
- **Pièce du client** : type (site, réseau social, contenu, logo, charte, capture), lien ou fichier.
- **Concept** : motivation, frein, bénéfice, description, rang.
- **Hook** : concept, texte, rang.
- **Image de référence** : hook, fichier, état.
- **Asset** : hook, placement, type (vidéo ou statique), fichier, texte d'annonce, état.
- **Génération** : asset ou image de référence concernés, fournisseur, modèle, coût estimé, coût réel, état, clé d'idempotence.

## Décisions de test

- Un bon test vérifie un comportement visible de l'extérieur : ce que renvoie l'application quand le créateur agit. Il ne teste pas la façon dont un module est écrit.
- **Couture principale : l'API HTTP de l'application**, testée de bout en bout avec un faux fournisseur de génération et un faux rédacteur, qui répondent sans appel externe. Précédent : les tests d'API de QG SEO, avec le lanceur de tests intégré à Node.
- **Couture secondaire : l'interface du module Génération.** C'est le seul endroit où un fournisseur réel est remplacé par un faux.
- Tests unitaires sur les deux modules purs : la Grille des 27 (répartition pour toute proportion, de 0 à 27 vidéos) et le Budget (estimation, cumul, blocage au plafond, absence de double facturation).
- Scénarios d'API à couvrir : parcours complet jusqu'à la valise ; refus d'ouvrir une étape non validée ; arrêt au plafond puis reprise après accord ; échec d'une génération puis nouvelle tentative ; refus d'accès sans adresse autorisée ; contenu du tableau récapitulatif et du ZIP.
- Les appels réels à FLORA et à Claude ne sont pas dans les tests automatiques. Ils sont vérifiés à la main sur une première valise réelle, qui sert aussi à mesurer le coût.

Coutures annoncées à Julien le 09/12/2026, sans objection de sa part.

## Hors périmètre

- Creative Intelligence : sa recommandation est un simple texte collé.
- Les workflows SEA, SMO et SEO. La structure les prévoit, la version 1 ne livre que le SMA.
- La version premium : vidéos façon UGC portées par les personas.
- L'accès des clients à l'application.
- Le dépôt des valises sur un Drive partagé Google.
- Le miroir FLORA : un projet FLORA par lancement, rangé selon le même schéma, pour les retouches à la main. Prévu après la version 1.
- La lecture automatique des comptes de réseaux sociaux.
- La mise en ligne des publicités dans Meta.
- Les autres agences du groupe. Un champ « agence » est prévu, sans gestion de droits par agence.
- La mesure des performances des assets et le retour des concepts gagnants vers les personas.

## Notes

- **Coût** : le premier jet d'une valise SMA est estimé à environ 37 à 40 $ avec les tarifs affichés par FLORA le 08/12/2026 (13 vidéos à environ 2,48 $, images à environ 0,18 $). Rien n'a été mesuré. Le prix d'une vidéo en 1080p ou de plus de 5 secondes n'est pas relevé.
- **MCP FLORA** : Julien rappelle le 09/12/2026 que FLORA a un serveur MCP (déjà connecté à Claude). Voie d'accès à FLORA pour l'application (MCP ou API à clé) à trancher ; le MCP sert dans tous les cas à prototyper une première valise depuis Claude.
- **FLORA** : l'API publique est en bêta et demande un abonnement payant. Le palier qui l'ouvre est à vérifier avant de commencer le module Génération.
- **Higgsfield** : à tester ensuite pour la vidéo, grâce au module interchangeable.
- **Critères du formulaire** : Julien doit en ajouter. Les contraintes sont donc stockées de façon extensible.
- **Longueurs des textes et zones de sécurité Meta** : à relever sur la documentation officielle de Meta au moment de l'implémentation, puis à placer dans la configuration du levier.
- **Durée de conservation** des valises et des fichiers des clients sur le VPS : non décidée.
- **Espace disque** du VPS : à vérifier avant la mise en service, les vidéos étant les fichiers les plus lourds.
- **Référente métier** : Mélissa Joubert, à l'origine du projet. Les formats, les placements et la qualité des résultats sont à lui faire valider.
