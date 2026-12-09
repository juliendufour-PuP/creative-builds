# 11 : Assets vidéo

**À construire :** Chaque emplacement vidéo de la grille est produit : FLORA anime l'image de référence validée (5 secondes, 720p, 9:16 par défaut), puis l'application ajoute le hook animé et le logo de fin. Chaque vidéo reçoit son texte d'annonce Meta. Le créateur suit l'avancement vidéo par vidéo.

**Bloqué par :** 08 Images de référence ; 09 Prototype de composition

**Statut :** ready-for-agent

- [ ] Les vidéos de la grille (13 par défaut) sont produites et remplissent le schéma
- [ ] Une vidéo n'est lancée que depuis une image de référence validée
- [ ] La durée, la résolution et le modèle vidéo sont des réglages, pas du code
- [ ] L'avancement s'affiche par vidéo et survit à la fermeture de la page
- [ ] Une vidéo en échec est signalée avec un bouton pour réessayer, sans double facturation
- [ ] Le coût estimé des vidéos est affiché avant le lancement, et l'arrêt au plafond fonctionne
- [ ] Chaque vidéo a un texte d'annonce complet
- [ ] Tests d'API avec un faux fournisseur : nombre de vidéos, échec puis nouvelle tentative, arrêt au plafond
- [ ] Une vérification à la main avec le vrai FLORA est faite et son coût réel relevé
