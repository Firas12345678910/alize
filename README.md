# Alizé

Jeu de survie en première personne, dans le navigateur. Ton bateau s'est brisé sur une île inconnue : récolte, pêche, bâtis un abri et explore un archipel de cinq îles généré à chaque partie.

**[Jouer](https://firas12345678910.github.io/alize/)** (ordinateur avec clavier et souris, Chrome ou Edge)

| | |
|---|---|
| ![Écran d'accueil et épave](captures/1.jpg) | ![Oasis du désert](captures/2.jpg) |
| ![Sommet de l'île de glace](captures/3.jpg) | ![Camp de la mangrove, la nuit](captures/4.jpg) |

## Dans le jeu

- Cinq îles, 30 lieux à découvrir et 10 grottes
- Montagne de glace à gravir aux piolets, désert et ses mirages, tribu cachée dans la mangrove, volcan en éruption
- Fonds marins à explorer en scaphandre
- Pluie, orages et tempêtes
- Trois emplacements de sauvegarde, gardés dans ton navigateur

Les commandes sont affichées dans le menu pause. **M** ouvre la carte, **J** l'index des animaux, **E** le sac.

## Développement

```sh
npm install
npm run dev     # http://localhost:5188
npm run build   # un seul fichier : dist/index.html
```

Le code est dans `src/`, les scripts de test dans `dev/` et `tools/`. Chaque envoi sur `main` republie le site.

## Crédits

Fait avec [Three.js](https://threejs.org). Sources et licences des sons : [CREDITS-SONS.md](CREDITS-SONS.md).
