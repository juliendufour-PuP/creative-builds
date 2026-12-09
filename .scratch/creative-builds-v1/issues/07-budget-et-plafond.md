# 07 : Budget et plafond

**À construire :** Chaque lancement a un plafond de génération, à 75 $ par défaut et modifiable. Le créateur voit le coût estimé avant une étape payante et le coût déjà dépensé. Au plafond, la génération s'arrête, le lancement passe « En attente d'accord », et reprend seulement après un accord explicite.

**Bloqué par :** 02 Créer un lancement

**Statut :** ready-for-agent

- [ ] Le plafond s'affiche et se modifie sur le lancement
- [ ] Le coût estimé d'une étape s'affiche avant qu'elle soit lancée
- [ ] Chaque génération enregistre fournisseur, modèle, coût estimé et coût réel
- [ ] Une génération qui ferait dépasser le plafond n'est pas lancée
- [ ] La reprise après accord est tracée (qui, quand, nouveau plafond)
- [ ] Une nouvelle tentative avec la même clé d'idempotence n'est pas comptée deux fois
- [ ] Tests unitaires du Budget : estimation, cumul, blocage, absence de double facturation
- [ ] Tests d'API : arrêt au plafond puis reprise après accord
