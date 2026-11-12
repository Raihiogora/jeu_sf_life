# Jeu SF Life

Jeu solo de science-fiction, d'exploration et de construction, conçu pour le navigateur.

> **Statut : phase de conception.** Ce dépôt documente les besoins exprimés et les pistes de réalisation ; les propositions techniques et mécaniques restent à valider.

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

## Principes

1. Ne pas générer toute la galaxie en détail dès le début.
2. Conserver la cohérence des mondes grâce à des graines de génération stables.
3. Enregistrer les découvertes et les modifications dans une sauvegarde.
4. Séparer simulation, données et rendu graphique.
5. Avancer par petits prototypes jouables.

## Première cible

Une carte planétaire hexagonale affichée dans le navigateur, navigable et reproductible, puis la construction de quelques bâtiments et leur sauvegarde.
