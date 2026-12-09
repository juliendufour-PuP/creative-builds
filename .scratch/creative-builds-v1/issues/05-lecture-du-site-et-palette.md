# 05 : Lecture du site et palette

**À construire :** L'application lit seule le site du client (textes, images, couleurs) et en tire un résumé de marque. Sans charte, elle propose une palette et un style déduits du site et des contenus. Le créateur corrige le résumé et la palette avant de lancer.

**Bloqué par :** 04 Pièces du client

**Statut :** fait en local (non déployé)

- [x] Le résumé de marque (offre, ton, arguments) s'affiche et se modifie
- [x] Une palette est proposée quand aucune charte n'est fournie ; avec une charte, c'est elle qui prime
- [x] Le créateur corrige chaque couleur de la palette, et la correction est enregistrée
- [x] Si le site ne peut pas être lu, le créateur est prévenu et peut saisir le résumé et la palette à la main
- [x] La lecture du site passe par une interface remplaçable par un faux dans les tests
- [x] Tests d'API : lecture réussie, site illisible, correction de la palette
