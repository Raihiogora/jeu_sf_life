# Colonie v0.2

## Boucle de jeu

1. Sélectionner une case **Roche** libre, par exemple `(-5, -4)`.
2. Construire un extracteur contre 10 des 20 minerais de départ. Un losange doré indique le bâtiment sur la carte.
3. Attendre au moins cinq secondes, puis utiliser **Récolter le minerai**. Toute la réserve de l’extracteur est ajoutée au stock.
4. Recharger le jeu à la même adresse et sélectionner l’extracteur pour poursuivre la production ou la récolte.

Chaque extracteur possède sa propre réserve de 20 minerais et produit une unité par tranche de cinq secondes. La production tient compte du temps écoulé pendant la fermeture de la page, jusqu’à la capacité de la réserve. Une récolte avant saturation conserve le temps déjà écoulé dans le cycle en cours. À saturation, un nouveau cycle commence à la récolte.

## Sauvegarde

Le jeu enregistre automatiquement les constructions et les récoltes confirmées dans IndexedDB. La sauvegarde est propre à l’adresse du jeu, y compris le port, et au profil de navigateur. Effacer les données du site efface la colonie. Le panneau signale une erreur si la sauvegarde est indisponible ou si l’écriture échoue.

La base `jeu-sf-life` utilise un schéma versionné. L’emplacement de sauvegarde est associé à la graine de la carte. Il contient le stock, les coordonnées axiales des extracteurs et le point de départ de leur production. Le terrain reste calculé à partir de la graine et des coordonnées.

Les opérations relisent la sauvegarde et appliquent les règles dans la même transaction IndexedDB. Deux onglets ne peuvent donc pas dépenser le même stock, occuper deux fois une case ou récolter deux fois la même réserve. Les onglets se signalent les écritures pour mettre leur affichage à jour.

Les règles de jeu sont définies dans `src/colony.ts`, les transactions dans `src/colony-save.ts` et le panneau dans `src/colony-panel.ts`. Les tests des règles utilisent une horloge contrôlée par leurs entrées.
