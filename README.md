# Venator

Navigateur OSINT basé sur Firefox : profil durci, page d'accueil avec outils d'enquête, modes Proxy et Tor, et une extension **Musique** intégrée.

![aperçu](icons/apercu.png)

## Installation

### Windows
1. Téléchargez le dépôt (`Code` → `Download ZIP`) et décompressez-le.
2. Lancez **`install.bat`** : il installe Firefox dans `firefox\` si vous n'avez ni Firefox ni LibreWolf.
3. Lancez **`venator.bat`** (ou `Venator Proxy.bat` / `Venator Tor.bat`).

### Linux
```sh
git clone https://github.com/moonrelax/venator.git && cd venator
sudo sh newtab/install.sh   # active la config Venator dans /usr/lib/firefox
./install-linux.sh          # ajoute les raccourcis au menu
./venator.sh                # ou --proxy / --tor
```

## Modes
| Lanceur | Effet |
|---|---|
| `venator` | profil normal |
| `--proxy` | proxy SOCKS5 public aléatoire + anti-fingerprinting |
| `--tor` | passe par Tor (le paquet `tor` doit être installé, il est lancé automatiquement) |

## Extension Musique
Lecteur sans pub qui utilise l'API InnerTube de YouTube Music (icône 🎵 dans la barre des favoris).
- recherche, file d'attente, radio automatique, aléatoire / répétition
- **import de playlists Spotify** : collez le lien d'une playlist ou d'un album (≤ 100 titres),
  ou un export CSV [Exportify](https://exportify.net) / une liste `Artiste - Titre`
- raccourcis : `Alt+Shift+P` lecture/pause, `Alt+Shift+N` suivant

## Structure
```
venator.sh / venator.bat   lanceurs
install.bat                installe Firefox (Windows)
template/                  user.js, thème, extensions, favoris
newtab/                    autoconfig (venator.cfg)
start/                     page d'accueil
music-ext/                 extension Musique
```

## Importer ses cookies

Fermez Venator, puis lancez `python import-cookies.py`. Le script trouve Firefox, LibreWolf, Waterfox, Floorp ou Zen et importe les cookies dans `profile/`. Chrome, Edge et Brave ne sont pas pris en charge, car leurs cookies sont chiffrés.

## Widgets

Les widgets de la page d'accueil sont enregistrés dans `start/widgets.json`, un fichier commun aux modes normal, proxy et Tor. Le menu ⚙ permet d'exporter et d'importer ce fichier.
