# Feuille de route initiale

## Phase 0 — Cadrage
- [x] Rédiger la vision initiale.
- [x] Décrire une architecture candidate.
- [x] Définir les principes des générateurs.
- [x] Trancher le langage et la pile graphique pour le prototype web.
- [ ] Choisir la gestion du temps et des combats.
- [ ] Choisir l'échelle de la construction.

## Phase 1 — Prototype hexagonal
- [x] Afficher une carte hexagonale dans le navigateur.
- [x] Zoom, déplacement et sélection des cases.
- [ ] Coordonnées stables et couture droite/gauche.
- [ ] Approche cohérente pour les pôles.
- [x] Génération déterministe simple du terrain.

**Livrable :** une carte navigable qui reste identique après rechargement.

## Phase 2 — Planète constructible
- [x] Livrer le jalon v0.2 avec un extracteur sur la roche, la production de minerai, la récolte et la sauvegarde locale.
- [x] Livrer le jalon v0.3 avec une raffinerie, une recette d’alliage et la sauvegarde des lots.
- [x] Livrer le jalon v0.4 avec un extracteur renforcé construit à partir de minerai et d’alliage.
- [ ] Biomes, reliefs et ressources.
- [ ] Bâtiments, coûts et première production.
- [x] Sauvegarde SQLite, chargement et import de la colonie locale.
- [x] Génération de la carte par le serveur Node.js et transmission au navigateur.
- [x] Tests des règles et du parcours de sauvegarde via l’API.
- [x] Menu de création et de reprise, retour au menu et copies de secours périodiques.
- [x] Fondation d’une planète vierge avec une maison mère de trois hexagones.

**Livrable :** une petite colonie persistante.

## Phase 3 — Échelle galactique
- [ ] Génération des secteurs et systèmes.
- [ ] Navigation entre galaxie, système et planète.
- [ ] Découverte progressive et voyages.

## Phase 4 — Factions et vaisseaux
- [ ] Génération de profils de factions.
- [ ] Influence territoriale et simulation de conflits.
- [ ] Générateur de vaisseaux et flottes.
- [ ] Diplomatie et interactions.

## Phase 5 — Consolidation
- [ ] Équilibrage et contenu.
- [ ] Optimisation sur grande galaxie.
- [ ] Tests de non-régression et migrations de sauvegardes.

## Conventions de travail proposées

Toute décision structurante doit être documentée. Développer par incréments testables et conserver la compatibilité des sauvegardes comme objectif de conception.
