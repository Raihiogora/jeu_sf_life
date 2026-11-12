# Serveur Node.js et sauvegarde SQLite

## Lancement

```sh
npm ci
npm run dev
```

En développement, Vite sert le client et monte la même API que le serveur Node.js. Pour tester le jeu compilé, lancer `npm run build`, puis `npm start`. Le serveur compilé écoute par défaut sur `http://127.0.0.1:4173/`. La variable `PORT` permet de changer ce port.

La base se trouve par défaut dans `data/jeu-sf-life.sqlite`. La variable `GAME_DB_PATH` permet de choisir un autre fichier pour lancer une partie distincte. Chaque fichier contient une colonie. Les deux modes de lancement utilisent le même fichier par défaut.

## Carte et commandes

| Route | Résultat |
| --- | --- |
| `GET /api/map` | Graine, rayon, version de génération et cases `{ q, r, kind, detail }`. |
| `GET /api/colony` | Stocks, bâtiments, révision et heure du serveur. |
| `POST /api/actions` | Applique une commande et renvoie son résultat ainsi que la colonie. |
| `POST /api/import` | Importe une sauvegarde du navigateur dans une partie vierge. |

Le serveur génère la carte à partir de la graine et de la version de génération enregistrées dans SQLite. Le navigateur utilise ces cases pour le rendu et les indications de construction. Le serveur vérifie lui-même le terrain et le stock avant d’appliquer une commande.

Une commande JSON contient un identifiant et une action. Par exemple, ce corps demande la construction d’un bâtiment sur une roche.

```json
{"id":"exemple-1","action":{"kind":"build","cell":{"q":-5,"r":-4}}}
```

Les actions possibles sont `build`, `build-reinforced`, `harvest`, `refine` et `collect`. Réutiliser le même identifiant pour réessayer la même commande renvoie son résultat sans appliquer une deuxième écriture. Le serveur valide les coordonnées et les commandes. L’API est destinée au jeu solo en local et accepte les requêtes sur `127.0.0.1` ou `localhost`.

## Enregistrement et reprise

La graine, les stocks, les bâtiments et les commandes sont stockés dans des tables SQLite. Une action validée débite les stocks et enregistre le bâtiment ou sa production dans une seule transaction. La base conserve les horodatages des extracteurs et les échéances des raffineries. Au redémarrage, les règles calculent la production à partir de l’heure du serveur et des valeurs enregistrées.

Pour importer une ancienne partie, ouvrir le jeu à la même adresse, sur le même port et avec le même profil de navigateur que la sauvegarde d’origine. Utiliser **Importer la sauvegarde du navigateur** dans **Colonie**. Le serveur vérifie notamment la graine, les types de terrain, les coordonnées et l’absence de bâtiments en double. Il refuse l’import après la première action enregistrée ou après un import réussi. La sauvegarde IndexedDB d’origine reste disponible.

Les tests d’intégration utilisent de vraies bases SQLite, dont un fichier rouvert après arrêt du serveur de test. Ils vérifient aussi la carte, l’import, la concurrence et le rejeu d’une commande.
