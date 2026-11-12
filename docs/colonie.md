# Colonie et raffinage

## Maison mère

La première construction d’une planète vierge est la maison mère. Choisir trois hexagones libres de terre ferme qui se touchent deux à deux. Les plaines, les plateaux et les roches peuvent accueillir la maison mère. La sélection est indiquée sur la carte et peut être modifiée avant confirmation.

La maison mère est gratuite. Le serveur enregistre les trois cases ensemble et celles-ci deviennent occupées. Les colonies déjà construites avant la v0.7 conservent leurs bâtiments et restent jouables.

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

Le serveur enregistre automatiquement les actions confirmées dans SQLite. Il conserve les stocks, les bâtiments, les cycles des extracteurs et les lots de raffinage. La production utilise l’heure du serveur. Un lot de raffinage peut être récupéré après arrêt et redémarrage du serveur.

Le menu permet de créer ou reprendre une planète. Le bouton **Quitter la planète** revient à ce menu. L’ancienne sauvegarde IndexedDB peut être importée depuis le menu ou depuis une planète d’origine vierge. L’import reprend aussi les lots de raffinage en cours. Voir le [fonctionnement du serveur et de l’import](backend.md).
