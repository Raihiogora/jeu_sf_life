# Jeu SF Life

Jeu solo de science-fiction, d'exploration et de construction, conçu pour le navigateur.

> **v0.4** — Carte hexagonale interactive avec extraction, raffinage et construction d’un extracteur renforcé.

## Vision

Explorer une galaxie unique et immense, voyager entre systèmes stellaires, visiter des planètes, construire des bases et développer des colonies dans un univers animé par des factions et leurs conflits.

Le jeu associe :
- une carte galactique découpée en territoires de factions ;
- des systèmes stellaires, des vaisseaux et des voyages spatiaux ;
- une carte 2D par planète visitée, idéalement hexagonale ;
- la construction et la gestion de ressources (avec une inspiration OGame) ;
- une génération procédurale progressive et reproductible ;
- un état persistant du monde.

## Documentation

- [Vision et gameplay](docs/vision.md)
- [Architecture technique](docs/architecture.md)
- [Génération procédurale](docs/generation.md)
- [Feuille de route](docs/roadmap.md)
- [Colonie et raffinage](docs/colonie.md)

## Principes

1. Ne pas générer toute la galaxie en détail dès le début.
2. Conserver la cohérence des mondes grâce à des graines de génération stables.
3. Enregistrer les découvertes et les modifications dans une sauvegarde.
4. Séparer simulation, données et rendu graphique.
5. Avancer par petits prototypes jouables.

## Lancer le prototype

Prérequis : Node.js 22 (22.12 ou supérieur) ou Node.js 24 et versions suivantes, npm et un navigateur avec WebGL et IndexedDB.

```sh
git clone https://github.com/Raihiogora/jeu_sf_life.git
cd jeu_sf_life
npm ci
npm run dev
```

Ouvrir l’adresse indiquée par Vite, généralement `http://localhost:5173`.

- **Déplacer** : faire glisser la carte à la souris ou au doigt. Au clavier, atteindre la carte avec Tab, puis utiliser les flèches.
- **Zoomer** : utiliser la molette autour du pointeur ou les boutons − et +.
- **Sélectionner** : cliquer ou toucher une case. Au clavier, appuyer sur Entrée pour sélectionner la case au centre.
- **Recentrer** : revenir à l’origine et au zoom initial.

## Construire un extracteur

Sélectionner une case **Roche** et utiliser le bouton **Construire** dans le panneau **Colonie**. Pour un premier essai, la case `(q = -5, r = -4)` se trouve au nord-ouest du centre. Réduire le zoom si nécessaire.

Le stock initial est de 20 minerais. Un extracteur coûte 10 minerais et en produit un toutes les 5 secondes, jusqu’à 20 en réserve. Le bouton **Récolter le minerai** transfère sa réserve au stock. Recharger la page et sélectionner la même case pour retrouver l’extracteur. Utiliser la même adresse et le même profil de navigateur pour reprendre la partie.

## Raffiner le minerai

Construire une raffinerie sur une case **Plaine** libre, par exemple `(q = -3, r = 0)`, pour 15 minerais. Sélectionner la raffinerie, puis utiliser **Raffiner** pour transformer 5 minerais en 1 alliage. Après 10 secondes, utiliser **Récupérer l’alliage** pour l’ajouter au stock. Un lot lancé reste disponible après rechargement, même si sa transformation se termine pendant la fermeture du jeu.

## Construire l’extracteur renforcé

Produire et récupérer deux alliages à la raffinerie. Sélectionner ensuite une case **Roche** libre, par exemple `(q = -4, r = -5)` si l’extracteur de base occupe `(-5, -4)`. Construire l’extracteur renforcé pour **10 minerais et 2 alliages**. Il produit **2 minerais toutes les 5 secondes** et stocke jusqu’à 20 minerais avant récolte.

## Tester et compiler

```sh
npm test
npm run build
npm run preview
```

`npm test` vérifie les projections, l’arrondi, la distance, la géométrie hexagonale et la reproductibilité du terrain, ainsi que les règles de construction, de production, de récolte, de raffinage et de production de l’extracteur renforcé. La compilation vérifie le TypeScript et produit les fichiers statiques dans `dist/`. `npm run preview` sert cette version localement.

## Carte v0.1

La carte est une région plane de rayon 16, soit 817 hexagones à pointes verticales. Une case est identifiée par ses coordonnées axiales `(q, r)`, avec la coordonnée cubique implicite `s = -q - r`. Le terrain est calculé à partir de la graine 22041 et des coordonnées. Son calcul est indépendant de PixiJS et de l’ordre de visite.

La géométrie se trouve dans `src/hex.ts`, la génération du terrain dans `src/terrain.ts`, et le rendu et les commandes dans `src/main.ts`.
