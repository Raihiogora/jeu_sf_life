# Architecture technique envisagée

> **La v0.5 utilise TypeScript et Node.js.** Les autres systèmes décrits ci-dessous restent des pistes d’architecture.

## Pile possible

| Responsabilité | Pile v0.5 |
| --- | --- |
| Interface web | TypeScript + Vite + PixiJS |
| API et simulation | Node.js + règles TypeScript partagées |
| Base de données | SQLite |
| Paramètres | Règles TypeScript et chemin SQLite configurable |
| Tests | Tests Node.js des règles et de l’API SQLite |

Voir le [fonctionnement du serveur v0.5](backend.md).

## Responsabilités du moteur

- **Monde** : galaxie, secteurs, systèmes, planètes et coordonnées.
- **Génération** : algorithmes reproductibles, paramètres, contraintes.
- **Simulation** : temps, production, IA des factions, événements.
- **Construction** : bâtiments, coûts, production, stockage.
- **Vaisseaux** : composants, flottes, déplacements, combats.
- **Persistance** : sauvegardes, migrations, données explorées ou modifiées.
- **Interface** : cartes, zoom, sélection et panneaux de gestion.

## Données et sauvegardes

L'univers est identifié par une **seed**. Les détails non modifiés peuvent être reconstruits à partir de cette seed, des coordonnées et de la **version du générateur**.

SQLite doit enregistrer notamment :
- les paramètres globaux de la partie ;
- les découvertes et états de visite ;
- les colonies, constructions et inventaires ;
- les modifications locales de terrain et ressources ;
- les acteurs et événements persistants des factions.

Éviter d'enregistrer systématiquement tous les hexagones possibles. Prévoir des migrations du schéma dès le début.

## Performances

- Génération paresseuse à mesure que le joueur explore.
- Découpage des cartes en secteurs et régions.
- Cache des données proches ou visibles.
- Simulation détaillée des zones actives et simulation agrégée des zones lointaines (à valider).
- Tests de continuité aux frontières de secteurs et sur la couture longitudinale.
