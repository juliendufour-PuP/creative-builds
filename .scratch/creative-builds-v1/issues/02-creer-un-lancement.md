# 02 : Créer un lancement

**À construire :** Le créateur crée un lancement : client, levier (SMA seul proposé), produit, recommandation de Creative Intelligence collée dans un champ libre, objectif de campagne (obligatoire), cible, ton, mentions obligatoires, interdits, date de livraison. Il l'enregistre en brouillon, le retrouve dans la liste des lancements avec son état, et voit ceux de ses collègues.

**Bloqué par :** 01 Socle et connexion

**Statut :** ready-for-agent

- [ ] Un lancement se crée avec client, levier, produit et objectif ; l'absence d'un champ obligatoire est signalée à côté du champ
- [ ] La recommandation et les contraintes optionnelles sont enregistrées et réaffichées
- [ ] Les contraintes sont stockées de façon extensible, pour accueillir les critères que Julien ajoutera
- [ ] Le lancement porte son auteur, son agence, ses dates et l'état « Brouillon »
- [ ] La liste montre tous les lancements avec client, levier, produit, état et auteur
- [ ] Un brouillon se rouvre et se modifie
- [ ] Tests d'API : création, validation des champs, liste, modification
