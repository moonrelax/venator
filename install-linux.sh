#!/usr/bin/env bash
# Ajoute « Venator » et « Venator (Tor) » au menu des applications
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"
APPS="$HOME/.local/share/applications"; mkdir -p "$APPS"
mk() { cat > "$APPS/$1.desktop" <<D
[Desktop Entry]
Type=Application
Name=$2
Comment=Navigateur OSINT
Exec="$DIR/venator.sh" $3
Icon=$4
Terminal=false
Categories=Network;WebBrowser;
D
}
mk venator "Venator" "" "$DIR/icons/v5-cible.png"
mk venator-proxy "Venator (Proxy)" "--proxy" network-vpn
mk venator-tor "Venator (Tor)" "--tor" security-high
echo "Raccourcis installés dans $APPS"
