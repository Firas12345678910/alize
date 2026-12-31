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

## Jouer en ligne

Jusqu'à 8 joueurs dans un même monde : amis, invitations, mondes gardés sur le serveur, discussion (touche T). Le code du serveur est dans `serveur/`.

- **Essayer sur son PC :** `cd serveur && npm ci && node serveur.js`, puis `npm run dev` à la racine et ouvrir `http://localhost:5173/?serveur=ws://localhost:8080`.
- **Mettre en ligne :** dans Google Cloud Shell, avec un projet dont la facturation est activée : `git clone https://github.com/Firas12345678910/alize && bash alize/serveur/deployer.sh`. Reporter l'adresse obtenue, en `wss://`, dans `src/net/config.js`.
- **Ouvrir depuis son PC, sans compte :** mettre `cloudflared-windows-amd64.exe` ([Cloudflare](https://github.com/cloudflare/cloudflared/releases)) dans `serveur/outils/`, lancer `node serveur/chez-moi.mjs 120` (minutes), puis reporter l'adresse affichée, en `wss://`, dans `src/net/config.js`. Elle change à chaque ouverture.
- **Durée :** le serveur ferme tout seul 2 heures après l'installation, en gardant les mondes. Relancer le script le rouvre. `DUREE_H=5 bash alize/serveur/deployer.sh` change la durée, `DUREE_H=0` la supprime.
- **Tests :** `cd serveur && node test.js` pour le serveur, `node dev/coop.mjs` pour deux joueurs.
