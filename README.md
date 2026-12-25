# ROM Library

La galerie de ROM d'Ednid Factory : un clic sur un jeu l'ouvre dans l'émulateur Ednid de sa console. Windows, Mac et Android.

| Consoles | Émulateur | Où |
| --- | --- | --- |
| Game Boy, Game Boy Color, Game Boy Advance, Nintendo DS | Virtual GBA / NDS | PC, Mac, Android |
| Nintendo 3DS | Virtual 3DS | PC, Mac |
| GameCube, Wii, Wii U | Virtual GameCube / Wii / Wii U | PC, Mac |

- **Ma galerie** : tes jeux (`.gb`, `.gbc`, `.gba`, `.nds`, `.zip`) copiés et rangés par console dans `Documents\ROM Library`. Favoris, recherche, tri, images, temps de jeu lu dans l'émulateur. Un dossier « suivi » est lu sur place, sans copie. Les jeux 3DS, GameCube, Wii et Wii U, trop gros pour être copiés, restent toujours à leur place.
- **Jeux à installer** : les jeux libres du dépôt [ROM-Library-Jeux](https://github.com/Hiryonn/ROM-Library-Jeux), installés en un clic.

Aucun jeu du commerce ni BIOS n'est fourni.

Le logiciel s'appelait « Ednid Roms » : si `Documents\Ednid Roms` ou `%APPDATA%\Ednid Roms` existe déjà, il continue de s'en servir et rien n'est perdu. Le dépôt, l'identifiant `ednid-roms` et l'`appId` gardent l'ancien nom pour que les mises à jour suivent.

## Ouvrir un jeu

Sur PC et Mac, la galerie note le jeu dans `a-ouvrir.json`, dans le dossier de données de l'émulateur, puis demande au launcher de l'ouvrir. L'émulateur efface la note en la lisant. S'il n'est pas installé, la galerie propose sa page dans la Boutique. Sur Android, le fichier est passé directement à l'application. À part cette note, la galerie ne fait que lire les données des émulateurs (temps de jeu, images).

## Sur Android

Le dossier `android/` contient la mise en page du téléphone. L'application se construit depuis le dépôt du launcher : `node scripts/android-app.js <ce dossier>`. Au premier jeu, on choisit le dossier de la galerie ; l'émulateur du téléphone peut suivre le même (*+ → Choisir un dossier*), ce qui évite une copie de chaque jeu. La galerie n'y lit pas le temps de jeu : Android garde les données de chaque application séparées.

## Ajouter un jeu au dépôt

**Une Release par jeu**, comme pour les épisodes d'AniWatch. Le plus simple : *Réglages → Ajouter un jeu au dépôt*, qui ouvre la page GitHub déjà remplie.

- Titre de la Release : le nom du jeu.
- Fichiers joints : la ROM, et des images si tu veux (`png`, `jpg`, `gif`, `webp`). Celle dont le nom commence par `pochette` passe en premier.
- Texte :

```
Auteur : Tangram Games
Licence : MIT
Source : https://github.com/SimonLarsen/tobutobugirl

La description du jeu.
```

Le dépôt est réservé aux jeux libres, ou dont l'auteur autorise la redistribution (`Licence : Autorisation de l'auteur`, avec le lien dans `Source`). Les jeux du commerce et leurs versions modifiées n'y ont pas leur place. Sans auteur, licence reconnue ou page d'origine, le jeu n'est pas affiché, et *Réglages* dit ce qui manque. Un fichier qui porte le code d'un jeu du commerce est refusé à l'installation ; ce contrôle ne les reconnaît pas tous.

## Lancer et construire

`lancer.bat` ouvre le logiciel, `construire-exe.bat` fabrique les `.exe`.

| Fichier | Rôle |
| --- | --- |
| `src/galerie.js` | dossiers, rangement, fiches et images |
| `src/depot.js` | bibliothèque en ligne : lecture des Releases, téléchargement et contrôles |
| `src/cartouches.js` | reconnaît les jeux GB, GBC, GBA et DS (copie de Virtual GBA / NDS) |
| `src/jeux.js` | y ajoute les jeux 3DS, GameCube, Wii et Wii U |
| `src/emulateurs.js` | choisit l'émulateur et lui passe le jeu |
| `renderer/app.js` | l'interface |

Tests : `npm test`, et `electron test/captures.js` avec tes propres jeux d'essai.

Game Boy, Nintendo DS, Nintendo 3DS, GameCube, Wii et Wii U sont des marques de Nintendo, qui n'est pas lié à ce logiciel.
