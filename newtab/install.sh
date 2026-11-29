#!/bin/sh
# À lancer une fois : sudo sh newtab/install.sh
D=$(dirname "$0"); FF=/usr/lib/firefox
install -m644 "$D/autoconfig.js" "$FF/defaults/pref/autoconfig.js"
install -m644 "$D/venator.cfg" "$FF/venator.cfg"
echo "OK -> $FF (redémarrez Venator)"
