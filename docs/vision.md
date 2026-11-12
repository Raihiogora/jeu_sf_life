# Vision et gameplay

## Besoins exprimés

- Jeu **solo** accessible sur le **web**.
- Science-fiction mêlant **vaisseaux spatiaux** et **aventures planétaires**.
- **Une galaxie unique** contenant un très grand nombre de lieux à visiter.
- **Factions** possédant des territoires, avec possibilité de guerres.
- Carte de la galaxie d'abord définie à l'échelle **macroscopique**, puis affinée lors de l'exploration.
- Carte de chaque planète **créée lors de la visite du joueur**.
- Cartes **2D**, avec préférence pour une grille **hexagonale**.
- Continuité des cartes planétaires en longitude : sortir à droite ramène à gauche.
- Traitement spécifique des **pôles** pour respecter la topologie planétaire.
- **Construction** d'une base et développement de sa planète.
- Inspiration partielle d'**OGame**, mais avec de véritables cartes.
- Persistance via **SQLite** envisagée ; paramètres via fichiers au besoin.
- Générateurs aléatoires de **planètes**, **factions** et **vaisseaux**.

## Boucles de jeu candidates

### Exploration
Découvrir secteurs, systèmes, planètes, ressources et anomalies.

### Construction
Implanter mines, centrales, infrastructures de production et défenses ; exploiter et transporter des ressources.

### Développement
Faire progresser les technologies, les colonies et les capacités spatiales.

### Interactions galactiques
Rencontrer des factions, négocier, commercer ou combattre selon leurs comportements.

Ces boucles sont des pistes et non des mécanismes définitivement validés.

## Questions ouvertes

1. Temps réel, tour par tour, ou temps continu avec pause ?
2. Déplacements et combats sur hexagones ou représentation plus abstraite ?
3. Construction bâtiment par bâtiment ou gestion par régions ?
4. Exploration à pied, en véhicule, par unités ou uniquement cartographique ?
5. Conditions de progression, victoire et défaite ?
6. Degré de réalisme scientifique et place du fantastique spatial ?
