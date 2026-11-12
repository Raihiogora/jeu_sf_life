# Serveur Node.js et sauvegarde SQLite

## Lancement

```sh
npm ci
npm run dev
```

En développement, Vite sert le client et monte la même API que le serveur Node.js. Pour tester le jeu compilé, lancer `npm run build`, puis `npm start`. Le serveur compilé écoute par défaut sur `http://127.0.0.1:4173/`. La variable `PORT` permet de changer ce port.

La base se trouve par défaut dans `data/jeu-sf-life.sqlite`. La variable `GAME_DB_PATH` permet de choisir un autre fichier. Chaque fichier peut contenir plusieurs planètes indépendantes. Les deux modes de lancement utilisent le même fichier par défaut.

## Carte et commandes

| Route | Résultat |
| --- | --- |
| `GET /api/planets` | Liste les planètes, de la dernière sauvegarde à la plus ancienne. |
| `POST /api/planets` | Crée une planète à partir de son nom. Peut aussi importer une sauvegarde du navigateur comme planète d’origine. |
| `GET /api/planets/:id/map` | Graine, rayon, version de génération et cases `{ q, r, kind, detail }`. |
| `GET /api/planets/:id/colony` | Stocks, bâtiments, révision, heure du serveur et date de sauvegarde. |
| `POST /api/planets/:id/actions` | Applique une commande à la planète et renvoie le résultat. |
| `POST /api/planets/:id/import` | Importe une sauvegarde du navigateur dans une planète vierge de même graine. |

Le serveur génère la carte à partir de la graine et de la version de génération enregistrées dans SQLite. Le navigateur utilise ces cases pour le rendu et les indications de construction. Le serveur vérifie lui-même le terrain et le stock avant d’appliquer une commande.

Une commande JSON contient un identifiant propre à la planète et une action. Par exemple, ce corps demande la construction d’un bâtiment sur une roche.

```json
{"id":"exemple-1","action":{"kind":"build","cell":{"q":-5,"r":-4}}}
```

Les actions possibles sont `found`, `build`, `build-reinforced`, `harvest`, `refine` et `collect`. Pour `found`, le champ `cells` remplace `cell` et contient exactement trois coordonnées axiales. Le serveur vérifie que les cases sont libres, sur terre ferme et adjacentes deux à deux. Sur une planète vierge, le serveur refuse les autres actions tant que la maison mère n’est pas placée. Réutiliser le même identifiant pour réessayer la même commande renvoie son résultat sans appliquer une deuxième écriture. Le serveur valide les coordonnées et les commandes. L’API est destinée au jeu solo en local et accepte les requêtes sur `127.0.0.1` ou `localhost`.

## Enregistrement et reprise

La création enregistre dans une transaction le nom, la graine et les stocks initiaux de la planète. SQLite rattache les stocks, la maison mère, les bâtiments et les commandes à l’identifiant de la planète. La maison mère et ses trois coordonnées sont enregistrées dans la même transaction que la commande de fondation. Une action validée débite les stocks et enregistre le bâtiment ou sa production dans une seule transaction. La base conserve les horodatages des extracteurs et les échéances des raffineries. Au redémarrage, les règles calculent la production à partir de l’heure du serveur et des valeurs enregistrées.

La migration de la v0.5 conserve la carte existante sous le nom **Planète d’origine**, avec ses stocks, bâtiments, lots et commandes. Pour importer depuis IndexedDB, ouvrir le jeu à la même adresse, sur le même port et avec le même profil de navigateur que la sauvegarde d’origine. Utiliser **Importer la sauvegarde du navigateur** depuis le menu ou depuis une planète d’origine vierge. Le serveur vérifie la graine, le terrain, les coordonnées et l’absence de bâtiments en double. La planète d’origine ne peut être importée qu’une seule fois. Un import sur une planète déjà jouée est refusé. La sauvegarde IndexedDB d’origine reste disponible.

## Copies de secours

Tant que le serveur tourne, il vérifie toutes les 15 minutes si une planète a été créée ou si une action a modifié une partie depuis la dernière copie. Il utilise l’API SQLite pour produire une copie cohérente de toutes les planètes et conserve les trois dernières copies dans `data/jeu-sf-life.sqlite.backups/` par défaut. Un fichier configuré avec `GAME_DB_PATH` a son propre dossier de copies.

Pour ouvrir une copie de secours, dupliquer le fichier de sauvegarde choisi puis démarrer le serveur en indiquant le chemin du duplicata dans `GAME_DB_PATH`.

Les tests d’intégration utilisent de vraies bases SQLite, dont un fichier rouvert après arrêt du serveur de test. Ils vérifient aussi la carte, l’import, la concurrence et le rejeu d’une commande.
