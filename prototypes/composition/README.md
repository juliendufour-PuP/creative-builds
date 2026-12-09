# Prototype de composition (JETABLE)

Code jetable du ticket 09. Il répond à une question et n'a pas vocation à durer : à supprimer une fois le module Composition écrit (tickets 10 et 11). Ne rien importer d'ici dans `serveur/`.

## La question

Avec quelle technologie poser le hook et le logo sur une image, et ajouter un hook animé et un logo de fin sur une vidéo, dans les zones de sécurité de chaque placement ?

## Les deux pistes

- **A, Chromium sans écran** (`piste-chromium.mjs`) : gabarit HTML et CSS, capturé par un navigateur piloté par playwright-core.
- **B, Satori + resvg** (`piste-satori.mjs`) : gabarit décrit en objets, mis en page par Satori (sous-ensemble de CSS, flexbox), dessiné en PNG par resvg. Aucun navigateur.

Dans les deux cas, la vidéo est assemblée par ffmpeg : la piste produit une image transparente par image de la vidéo (hook animé, puis logo de fin) et ffmpeg la pose sur la vidéo source. Le filtre `drawtext` de ffmpeg n'est pas une piste : il n'est pas compilé dans toutes les versions (absent sur ce poste) et ne sait pas mettre un texte en page.

## Lancer

    npm install
    node piste-chromium.mjs
    node piste-satori.mjs

L'image et la vidéo d'exemple sont fabriquées par ffmpeg (aucune génération payante). Les rendus vont dans `sorties/`.

## Mesures (MacBook Apple Silicon, 09/12/2026, deux passes)

| | Chromium | Satori + resvg |
|---|---|---|
| Démarrage | 1,0 à 2,7 s | aucun |
| Image fil 1080 x 1350 | 0,6 à 1,1 s | 0,2 s |
| Image story 1080 x 1920 | 0,5 à 0,6 s | 0,2 s |
| Vidéo Reel 5 s, 1080 x 1920, 30 images/s | 4,5 à 5,8 s | 6,6 à 10,4 s |
| Mémoire au plus haut (avec ffmpeg) | 890 à 920 Mo | 550 à 675 Mo |

Les rendus des deux pistes sont visuellement identiques sur cet exemple (`sorties/planche.png`).

**Non mesuré sur le VPS.** Rien n'y a été installé. Il a 2 cœurs et environ 3,5 Go de mémoire disponible : les deux pistes y tiennent, mais les temps y seront plus longs. À mesurer au premier déploiement de la Composition.

## Zones de sécurité de Meta (relevées le 09/12/2026)

- **Stories et Reels 9:16, Facebook et Instagram** : laisser libres 14 % en haut, 35 % en bas, 6 % de chaque côté. Sources : fiches Ads Guide (`facebook.com/business/ads-guide/update/…/instagram-story`, `instagram-reels`, `facebook-story`, `facebook-facebook-reels`).
- **Avec un avertissement légal sur un Reel** : 40 % en bas. Source : `facebook.com/business/help/980593475366490`.
- **Fil 4:5** : aucun chiffre officiel, seulement la consigne de laisser les bords inférieurs et latéraux libres (même page d'aide). Le prototype prend 6 %, c'est notre choix.
- **Taille recommandée par Meta** : 1440 x 1800 (4:5) et 1440 x 2560 (9:16). 1080 x 1350 et 1080 x 1920 ont le même ratio.
- **Proportion de texte** : plus de règle chiffrée sur les pages lues.

Réserve : les fiches ont été lues par un outil qui résume la page ; les chiffres concordent entre toutes les fiches, à recontrôler dans l'aperçu du Gestionnaire de publicités, qui affiche la zone en surimpression.

## Conclusion

**Retenu : Satori + resvg pour le dessin, ffmpeg pour la vidéo.** Même rendu que Chromium sur ce cas, sans navigateur à installer, à isoler et à tenir à jour sur un VPS partagé, avec moins de mémoire et des images fixes trois fois plus rapides. Chromium n'est plus rapide que sur la vidéo, de quelques secondes.

Limites acceptées : Satori ne connaît qu'une partie de CSS (flexbox, pas de grille), et les polices doivent être fournies en TTF, OTF ou WOFF. Le gabarit restera décrit indépendamment du moteur, pour pouvoir passer à Chromium si un effet de texte l'exige.
