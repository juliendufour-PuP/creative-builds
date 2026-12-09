# 08 : Images de référence

**À construire :** Après validation des hooks, l'application génère une image de référence par couple concept + hook, soit 9, sans texte dans l'image. La génération tourne en tâche de fond : le créateur peut fermer la page et revenir. Les images remplissent le schéma. Le créateur régénère une image, avec une consigne libre si besoin, puis valide les 9.

**Bloqué par :** 06 Concepts et hooks ; 07 Budget et plafond

**Statut :** ready-for-agent

- [ ] Avant de commencer : le mode d'accès à FLORA pour l'application (API à clé ou MCP) est vérifié et noté dans la spécification, ainsi que l'abonnement requis
- [ ] Le module Génération expose « générer une image » et « animer une image » ; FLORA est le premier fournisseur, remplaçable sans toucher aux autres modules
- [ ] Les 9 images se génèrent en tâche de fond, dans un service séparé du serveur web, avec un état suivi par image
- [ ] Les images tiennent compte de la palette, du logo fourni en référence et des contenus du client
- [ ] Une image en échec est signalée sur son emplacement avec un bouton pour réessayer ; les autres ne sont pas perdues
- [ ] Une image se régénère seule, avec une consigne libre facultative
- [ ] La validation des 9 images ouvre la déclinaison ; elle reste fermée avant
- [ ] Le modèle d'image est un réglage, pas du code
- [ ] Tests d'API avec un faux fournisseur : génération, échec puis nouvelle tentative, régénération, validation
- [ ] Une vérification à la main avec le vrai FLORA est faite et son coût réel relevé
