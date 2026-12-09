# 06 : Concepts et hooks

**À construire :** Le créateur demande les propositions. Claude (Opus 5.5) propose 3 concepts, chacun décrit par une motivation d'achat distincte, le frein qu'il lève et le bénéfice qu'il promet, et 3 hooks par concept écrits pour sa motivation. Les propositions remplissent le schéma. Le créateur modifie un texte, redemande un concept ou un hook précis, puis valide l'ensemble. Rien ne se génère en image avant cette validation.

**Bloqué par :** 03 Schéma filaire du workflow ; 05 Lecture du site et palette

**Statut :** ready-for-agent

- [ ] 3 concepts et 9 hooks apparaissent dans le schéma, à la place des emplacements filaires
- [ ] Les propositions tiennent compte de la recommandation, du résumé de marque et des contraintes
- [ ] Un mot interdit dans un hook est signalé
- [ ] Un concept ou un hook se modifie à la main et se redemande seul, sans toucher aux autres
- [ ] La validation fait passer le lancement à « Concepts et hooks validés » ; l'étape suivante reste fermée avant
- [ ] La rédaction passe par une interface remplaçable par un faux dans les tests
- [ ] Tests d'API : proposition, modification, nouvelle demande, validation, refus d'ouvrir l'étape suivante sans validation
