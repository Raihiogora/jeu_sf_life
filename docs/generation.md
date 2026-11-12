# Génération procédurale

## Principes

Chaque entité est générée de manière **déterministe** : mêmes paramètres, mêmes coordonnées, même seed et même version des règles produisent le même résultat.

Séparer les données calculées des modifications qui doivent rester sauvegardées. Utiliser des probabilités pondérées et des contraintes plutôt que des tirages complètement indépendants.

## Échelles

1. **Galaxie** : structure générale, densités d'étoiles et territoires initiaux des factions.
2. **Secteur spatial** : systèmes et particularités locales.
3. **Système stellaire** : étoiles, orbites, planètes, lunes et astéroïdes.
4. **Planète** : propriétés physiques, climat, géologie et grandes zones de terrain.
5. **Région / hexagone** : biome, relief, ressources et éléments particuliers.

Affiner les données lors de la visite sans modifier les résultats déjà connus.

## Planètes

**Familles candidates :** tellurique, géante gazeuse, océanique, glacée, désertique, volcanique, etc.

**Paramètres candidats :**
- type et énergie reçue de l'étoile ;
- orbite, rotation, masse et gravité ;
- atmosphère, pression et composition ;
- températures, eau ou autres liquides ;
- tectonique, reliefs et activité volcanique ;
- géologie et répartition des ressources ;
- présence éventuelle de vie.

Les biomes et matériaux doivent découler de ces conditions et rester spatialement cohérents.

### Géométrie des cartes

La longitude est périodique : à l'est du dernier méridien se trouve le premier.

**Attention :** une grille d'hexagones régulière sur un rectangle ne représente pas exactement une sphère aux pôles. Pour un premier prototype, étudier une carte cylindrique avec traitement spécial des zones polaires. À terme, un maillage sphérique à singularités (par exemple avec pentagones) est envisageable.

## Factions

Les profils peuvent combiner origine, gouvernement, culture, économie, spécialisation technologique, diplomatie, préférence de colonisation et doctrine militaire.

Ces caractéristiques doivent influencer la localisation, l'expansion et les comportements des factions. Les conflits peuvent faire évoluer les frontières de la macro-carte.

## Vaisseaux

Assembler les modèles à partir de rôles et de composants :
- coque et taille ;
- propulsion et production d'énergie ;
- stockage et modules utilitaires ;
- capteurs, armes et protections ;
- coût en ressources, technologies et contraintes de compatibilité.

Rôles candidats : explorateur, transporteur, minier, patrouilleur, croiseur, colonisateur.

## Tests indispensables

- Reproductibilité d'une seed.
- Stabilité indépendamment de l'ordre d'exploration.
- Continuité entre secteurs et aux frontières des cartes.
- Persistance des modifications après rechargement.
- Compatibilité des sauvegardes entre versions.
