// ===== Mode Proxy / Tor (profil séparé, anonymisé) =====
user_pref("network.proxy.socks_remote_dns", true);
user_pref("network.proxy.no_proxies_on", "");
user_pref("network.proxy.allow_hijacking_localhost", true);
user_pref("network.proxy.failover_direct", false);          // coupe-circuit : jamais de connexion directe
user_pref("network.trr.mode", 5);
user_pref("network.dns.blockDotOnion", false);
user_pref("network.http.http3.enable", false);              // QUIC/UDP ne passe pas par Tor
user_pref("media.peerconnection.enabled", false);           // WebRTC coupé
user_pref("media.navigator.enabled", false);
user_pref("privacy.resistFingerprinting", true);
user_pref("privacy.resistFingerprinting.letterboxing", true);
user_pref("browser.privatebrowsing.autostart", true);
user_pref("webgl.disabled", true);
user_pref("geo.enabled", false);
user_pref("dom.security.https_only_mode", false);           // les .onion sont en http
user_pref("dom.security.https_only_mode_pbm", true);
user_pref("browser.toolbars.bookmarks.visibility", "never");
user_pref("browser.startup.homepage", "https://ipleak.net");
