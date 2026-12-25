# ROM Library

La galerie de ROM d'Ednid Factory, à côté de l'émulateur Virtual GBA / NDS : Game Boy, Game Boy Color, Game Boy Advance et Nintendo DS, sur Windows, Mac et Android.

- **Ma galerie** : tes jeux (`.gb`, `.gbc`, `.gba`, `.nds`, `.zip`) copiés et rangés par console dans `Documents\ROM Library`. Favoris, recherche, tri, images, temps de jeu lu dans l'émulateur. Un dossier « suivi » est lu sur place, sans copie.
- **Jeux à installer** : les jeux libres du dépôt [ROM-Library-Jeux](https://github.com/Hiryonn/ROM-Library-Jeux), installés en un clic.

Aucun jeu du commerce ni BIOS n'est fourni.

Le logiciel s'appelait « Ednid Roms » : si `Documents\Ednid Roms` ou `%APPDATA%\Ednid Roms` existe déjà, il continue de s'en servir et rien n'est perdu. Le dépôt, l'identifiant `ednid-roms` et l'`appId` gardent l'ancien nom pour que les mises à jour suivent.

## Relier l'émulateur

Dans Virtual GBA / NDS, *Ajouter des jeux*, puis choisir le dossier de la galerie. À faire une seule fois : l'émulateur relit ce dossier à chaque ouverture. La galerie lit les données de l'émulateur (temps de jeu, dernière image) et n'y écrit jamais.

## Sur Android

Le dossier `android/` contient la mise en page du téléphone. L'application se construit depuis le dépôt du launcher : `node scripts/android-app.js <ce dossier>`. Au premier jeu, on choisit le dossier de la galerie ; l'émulateur du téléphone suit le même (*+ → Choisir un dossier*). La galerie n'y lit pas le temps de jeu : Android garde les données de chaque application séparées.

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
| `src/cartouches.js` | reconnaît les fichiers de jeu (copie de Virtual GBA / NDS) |
| `renderer/app.js` | l'interface |

Tests : `npm test`, et `electron test/captures.js` avec tes propres jeux d'essai.

Game Boy, Game Boy Advance et Nintendo DS sont des marques de Nintendo, qui n'est pas lié à ce logiciel.
