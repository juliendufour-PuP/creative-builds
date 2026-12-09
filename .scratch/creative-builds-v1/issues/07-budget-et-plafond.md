# 07 : Budget et plafond

**À construire :** Chaque lancement a un plafond de génération, à 75 $ par défaut et modifiable. Le créateur voit le coût estimé avant une étape payante et le coût déjà dépensé. Au plafond, la génération s'arrête, le lancement passe « En attente d'accord », et reprend seulement après un accord explicite.

**Bloqué par :** 02 Créer un lancement

**Statut :** fait en local (non déployé)

- [x] Le plafond s'affiche et se modifie sur le lancement
- [x] Le coût estimé d'une étape s'affiche avant qu'elle soit lancée
- [x] Chaque génération enregistre fournisseur, modèle, coût estimé et coût réel
- [x] Une génération qui ferait dépasser le plafond n'est pas lancée
- [x] La reprise après accord est tracée (qui, quand, nouveau plafond)
- [x] Une nouvelle tentative avec la même clé d'idempotence n'est pas comptée deux fois
- [x] Tests unitaires du Budget : estimation, cumul, blocage, absence de double facturation
- [x] Tests d'API : arrêt au plafond puis reprise après accord
