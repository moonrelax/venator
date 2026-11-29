#!/usr/bin/env bash
# Venator 5 — lanceur Linux
#   ./venator.sh                         mode normal
#   ./venator.sh --proxy                 mode proxy (proxy gratuit ProxyScrape, testé automatiquement)
#   ./venator.sh --tor                   mode proxy via Tor
set -e
DIR="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"

notify() { echo "Venator : $1" >&2; command -v notify-send >/dev/null && notify-send "Venator" "$1" || true; }
port_open() { (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null; }
fileurl() { python3 -c 'import sys,pathlib;print(pathlib.Path(sys.argv[1]).as_uri())' "$1"; }

start_tor() {
  for p in 9050 9150; do port_open 127.0.0.1 $p && { PHOST=127.0.0.1; PPORT=$p; return; }; done
  command -v tor >/dev/null || { notify "Tor n'est pas installé (sudo pacman -S tor  /  sudo apt install tor)"; exit 1; }
  mkdir -p "$DIR/tor-data" && chmod 700 "$DIR/tor-data" && : > "$DIR/tor-data/tor.log"
  tor --SocksPort 9050 --DataDirectory "$DIR/tor-data" --RunAsDaemon 1 --Log "notice file $DIR/tor-data/tor.log"
  notify "Connexion au réseau Tor…"
  for _ in $(seq 60); do grep -q "Bootstrapped 100%" "$DIR/tor-data/tor.log" 2>/dev/null && { PHOST=127.0.0.1; PPORT=9050; return; }; sleep 1; done
  notify "Impossible de se connecter à Tor (voir tor-data/tor.log)"; exit 1
}

PROXY_API="https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=socks5&proxy_format=ipport&format=text&timeout=3000"
pick_proxy() {
  notify "Récupération des proxys ProxyScrape…"
  LIST=$(curl -fsS -m 20 "$PROXY_API" | tr -d '\r' | grep -E '^[0-9.]+:[0-9]+$' | shuf | head -80) \
    || { notify "ProxyScrape injoignable."; exit 1; }
  notify "Test de $(echo "$LIST" | wc -l) proxys…"
  # Garde le premier proxy qui charge réellement une page HTTPS
  OK=$(echo "$LIST" | xargs -P 40 -I{} sh -c \
    'curl -fs -m 8 --socks5-hostname {} https://api.ipify.org >/dev/null && echo {}' 2>/dev/null | head -1)
  [ -n "$OK" ] || { notify "Aucun proxy fonctionnel trouvé, réessayez."; exit 1; }
  PTYPE=socks5; PHOST=${OK%:*}; PPORT=${OK#*:}
}

MODE=normal
case "$1" in
  --tor)   MODE=proxy; shift; set -- tor "$@" ;;
  --proxy) MODE=proxy; shift ;;
esac

if [ $MODE = proxy ]; then
  if [ "$1" = tor ]; then shift; PTYPE=socks5; start_tor; else pick_proxy; fi
  port_open "$PHOST" "$PPORT" || { notify "Proxy $PHOST:$PPORT injoignable — lancement annulé."; exit 1; }

  PROFILE="$DIR/profile-proxy"
  if [ ! -d "$PROFILE" ]; then
    mkdir -p "$PROFILE/extensions"
    cp "$DIR"/template/extensions/*.xpi "$PROFILE/extensions/"
  fi
  [ -f "$PROFILE/places.sqlite" ] || cp "$DIR/template/places.sqlite" "$DIR/template/favicons.sqlite" "$PROFILE/"
  mkdir -p "$PROFILE/chrome" && cp -r "$DIR/template/chrome/." "$PROFILE/chrome/"
  echo '#navigator-toolbox{border-top:3px solid #a46cff !important}' >> "$PROFILE/chrome/userChrome.css"
  { cat "$DIR/template/user.js" "$DIR/anon.js"
    echo 'user_pref("network.proxy.type", 1);'
    if [ "$PTYPE" = http ]; then
      for k in http ssl; do echo "user_pref(\"network.proxy.$k\", \"$PHOST\"); user_pref(\"network.proxy.${k}_port\", $PPORT);"; done
    else
      echo "user_pref(\"network.proxy.socks\", \"$PHOST\"); user_pref(\"network.proxy.socks_port\", $PPORT);"
      echo "user_pref(\"network.proxy.socks_version\", ${PTYPE#socks});"
    fi
    echo "user_pref(\"browser.startup.homepage\", \"$(fileurl "$DIR/start/index.html")\");"
  } > "$PROFILE/user.js"
  notify "Mode proxy : $PTYPE $PHOST:$PPORT"
else
  PROFILE="$DIR/profile"
  [ -d "$PROFILE" ] || cp -r "$DIR/template" "$PROFILE"
  cp "$DIR/template/user.js" "$PROFILE/user.js"
  cp -r "$DIR/template/chrome/." "$PROFILE/chrome/"
  echo "user_pref(\"browser.startup.homepage\", \"$(fileurl "$DIR/start/index.html")\");" >> "$PROFILE/user.js"
fi

python3 "$DIR/search-engines.py" "$PROFILE" 2>/dev/null || true

[ -x "$DIR/firefox/firefox" ] && exec "$DIR/firefox/firefox" --no-remote --profile "$PROFILE" "$@"
for b in librewolf firefox firefox-esr; do
  if command -v "$b" >/dev/null; then exec "$b" --no-remote --profile "$PROFILE" "$@"; fi
done
for f in io.gitlab.librewolf-community org.mozilla.firefox; do
  if command -v flatpak >/dev/null && flatpak info "$f" >/dev/null 2>&1; then
    exec flatpak run --filesystem="$DIR" "$f" --no-remote --profile "$PROFILE" "$@"
  fi
done
notify "installez LibreWolf ou Firefox."
exit 1
