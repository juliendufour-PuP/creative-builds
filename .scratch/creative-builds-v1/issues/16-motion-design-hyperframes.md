# 16. Vidéos motion design avec HyperFrames (essai)

Statut : fait le 18/12/2026, à valider sur l'essai de bout en bout (demande de Julien : tester l'outil de bout en bout avec HyperFrames au lieu d'une clé FLORA ou Higgsfield).

## Pourquoi

Les tickets 08, 10, 11 et 12 (images de référence, statiques, vidéos, valise) attendent un accès à FLORA. Pour tester l'outil de bout en bout tout de suite, la génération passe provisoirement par HyperFrames : du motion design typographique rendu sur le poste, sans frais.

## Ce qui est fait

- [x] Étape « Vidéos motion design » sur la page d'un lancement aux concepts validés : 9 vidéos (une par hook), état par vidéo, lecteur, nouvelle version avec consigne libre.
- [x] Scénario écrit par le Claude Code du poste (Sonnet par défaut), hook validé gardé mot pour mot en scène 1.
- [x] Gabarit HyperFrames aux couleurs de la palette, avec logo et photos du client, zones de sécurité des Reels.
- [x] Rendu par HyperFrames 0.10.46 (dépendance figée), FFmpeg détecté seul (y compris le paquet winget), statistiques d'usage coupées.
- [x] Migration 007, 8 tests (faux moteur et faux rendu), 99 tests verts.
- [x] Agent testeur et client fictif (`essais/parcours-createur/`).

- [x] Premier essai de bout en bout (agent testeur, 18/12/2026) : parcours complet, 9 vidéos sans échec. Corrigé ensuite : bouton « Valider » bloqué après une redemande de hook, mention obligatoire posée sur l'écran de fin, téléchargement des MP4, vidéos gardées pour mémoire dans l'export, budget distinguant l'essai (sans frais) de FLORA, étape vidéos dans le parcours, vignettes, libellés.

- [x] Concepts validés rouvrables (« Modifier les concepts et les hooks »), concept redemandé avec une consigne, vidéos d'un concept ou d'un hook changé oubliées et refaites seules. Style vidéo « UGC » choisi par Claude quand le concept repose sur un créateur qui parle face caméra : ses phrases en sous-titres mot à mot sur les photos du client (maquette du script, sans personne filmée). Essayé sur le concept 3 d'Atelier Brise le 18/12/2026.

## Reste

- Un vrai créateur ou un avatar qui parle (voix, visage) demande un autre fournisseur (avatar et synthèse vocale) : à décider.

- Variété : les 9 vidéos suivent le même gabarit, sans son ; la consigne ne change que les textes, pas le rythme.
- L'import ne recrée pas les vidéos (à refaire avec « Générer les vidéos »).
- FFmpeg dans les installateurs Windows et Mac des créateurs.
- Décider si l'essai devient une vraie étape (avant ou à la place des images FLORA) ou reste un mode de démonstration.
