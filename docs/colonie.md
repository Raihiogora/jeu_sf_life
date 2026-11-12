# Colonie et raffinage

## Boucle de jeu

1. Sélectionner une case **Roche** libre, par exemple `(-5, -4)`.
2. Construire un extracteur contre 10 des 20 minerais de départ. Un losange doré indique le bâtiment sur la carte.
3. Attendre au moins cinq secondes, puis utiliser **Récolter le minerai**. Toute la réserve de l’extracteur est ajoutée au stock.
4. Recharger le jeu à la même adresse et sélectionner l’extracteur pour poursuivre la production ou la récolte.

Chaque extracteur possède sa propre réserve de 20 minerais et produit une unité par tranche de cinq secondes. La production tient compte du temps écoulé pendant la fermeture de la page, jusqu’à la capacité de la réserve. Une récolte avant saturation conserve le temps déjà écoulé dans le cycle en cours. À saturation, un nouveau cycle commence à la récolte.

## Raffinerie

Une raffinerie coûte 15 minerais et se construit sur une case **Plaine** libre, par exemple `(-3, 0)`. Un carré bleu la repère sur la carte. Pour financer l’extracteur, la raffinerie et le premier lot à partir du stock initial de 20 minerais, il faut récolter au total 10 minerais.

Le bouton **Raffiner** débite immédiatement 5 minerais et lance un lot de 10 secondes. Le bouton **Récupérer l’alliage** ajoute 1 alliage au stock lorsque le lot est terminé. Chaque raffinerie traite un lot à la fois. Il faut récupérer l’alliage avant d’en lancer un autre.

## Extracteur renforcé

L’extracteur renforcé se construit sur une case **Roche** libre pour 10 minerais et 2 alliages. Les deux ressources sont débitées à la construction. Un losange violet le repère sur la carte. Sur la graine du prototype, la case `(-4, -5)` est une roche proche de l’emplacement d’exemple de l’extracteur de base.

Il produit deux minerais par cycle de cinq secondes, avec une réserve de 20 minerais. La récolte transfère toute la réserve au stock. Le temps écoulé avant la fin du cycle est conservé si la réserve n’était pas pleine. La production pendant la fermeture du jeu s’arrête quand la réserve est pleine.

## Sauvegarde

Le jeu enregistre automatiquement les constructions, les récoltes, les lancements de lot et les récupérations d’alliage confirmés dans IndexedDB. La sauvegarde est propre à l’adresse du jeu, y compris le port, et au profil de navigateur. Effacer les données du site efface la colonie. Le panneau signale une erreur si la sauvegarde est indisponible ou si l’écriture échoue.

La base `jeu-sf-life` utilise un schéma versionné. L’emplacement de sauvegarde est associé à la graine de la carte. Il contient les stocks de minerai et d’alliage, les coordonnées axiales des bâtiments, le point de départ de production des extracteurs et l’heure de fin des lots de raffinage. Au chargement d’une sauvegarde v0.2, le stock de minerai et les extracteurs sont repris, avec un stock d’alliage à zéro et aucune raffinerie. La v0.4 conserve les stocks, les bâtiments et les lots de la v0.3. Les extracteurs issus des anciennes sauvegardes gardent leur production d’un minerai par cycle. Après la mise à niveau de la base, ouvrir la partie avec la v0.4 ou une version compatible. Le terrain reste calculé à partir de la graine et des coordonnées.

Les opérations relisent la sauvegarde et appliquent les règles dans la même transaction IndexedDB. Deux onglets ne peuvent donc pas dépenser le même stock, occuper deux fois une case, récolter deux fois la même réserve ou récupérer deux fois le même alliage. Les onglets se signalent les écritures pour mettre leur affichage à jour.

Les règles de jeu sont définies dans `src/colony.ts`, les transactions dans `src/colony-save.ts` et le panneau dans `src/colony-panel.ts`. Les tests des règles utilisent une horloge contrôlée par leurs entrées.
