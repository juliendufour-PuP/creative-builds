# 03 : Schéma filaire du workflow

**À construire :** Dès le réglage d'un lancement, le créateur voit le schéma du workflow en arbre de gauche à droite : produit, 3 concepts, 9 hooks, 27 emplacements rangés par placement (fil 4:5, story 9:16, Reel 9:16). Le schéma est filaire : rien n'est encore produit. Un curseur règle la proportion vidéos / statiques, à 13 / 14 par défaut, et le schéma montre aussitôt quels emplacements sont des vidéos. Le créateur peut corriger un emplacement à la main.

**Bloqué par :** 02 Créer un lancement

**Statut :** fait en local (non déployé)

- [x] Le schéma affiche 1 produit, 3 concepts, 9 hooks et 27 emplacements reliés
- [x] Les placements du SMA viennent de la configuration du levier, pas du code de l'écran
- [x] Par défaut : 9 Reels vidéo, 4 stories vidéo, 5 stories statiques, 9 fils statiques
- [x] Quand la proportion change, les vidéos remplissent d'abord les Reels, puis les stories, puis le fil
- [x] Le créateur peut basculer un emplacement entre vidéo et statique ; les totaux affichés suivent
- [x] La répartition est enregistrée avec le lancement
- [x] Tests unitaires de la Grille des 27 pour toute proportion de 0 à 27 vidéos
- [x] Le schéma reste lisible en mode clair et sombre et sur un écran d'ordinateur portable

## État

Fait et vérifié en local le 09/12/2026, en mode clair et sombre, à 1200 et 1280 px de large. La répartition s'enregistre avec le lancement (nombre de vidéos et corrections à la main).
