# 12 : Relecture et valise

**À construire :** Le créateur relit les 27 assets depuis le schéma : il ouvre un asset, corrige son texte d'annonce, le régénère ou le valide. Quand tout est validé, l'application range la valise « Valise - Client - Levier - Date » avec un sous-dossier par concept et un tableau récapitulatif, et le créateur la télécharge en ZIP. La valise reste consultable dans l'application.

**Bloqué par :** 10 Assets statiques ; 11 Assets vidéo

**Statut :** ready-for-agent

- [ ] Un clic sur un asset du schéma l'ouvre avec son fichier, son texte et ses actions
- [ ] Un asset se régénère seul ; un texte d'annonce se corrige à la main
- [ ] Rien n'entre dans la valise sans validation de l'asset par le créateur
- [ ] La valise ne se constitue que lorsque les 27 assets sont validés
- [ ] La valise porte le nom « Valise - Client - Levier - Date » et contient un sous-dossier par concept
- [ ] Le tableau récapitulatif liste pour chaque asset : concept, motivation, hook, placement, type, fichier, texte d'annonce
- [ ] Le ZIP se télécharge et contient les 27 fichiers et le tableau
- [ ] Le lancement passe à « Valise prête » et la valise se rouvre depuis la liste
- [ ] Le coût réel total du lancement est affiché
- [ ] Tests d'API : parcours complet jusqu'à la valise, contenu du tableau et du ZIP, refus de constituer une valise incomplète
