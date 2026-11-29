#!/usr/bin/env python3
"""Venator : importe les cookies de votre navigateur (famille Firefox) dans le profil Venator.

Usage : python import-cookies.py      (Windows : double-clic possible)
- Détecte Firefox, LibreWolf, Waterfox, Floorp, Zen et leurs profils.
- Venator doit être fermé (le script attend sa fermeture).
- Une sauvegarde cookies.sqlite.bak est faite avant l'import.
Chrome/Edge/Brave/Opera : cookies chiffrés (Windows : chiffrement lié à l'application) — non pris en charge.
Le mode Proxy/Tor (profile-proxy) n'est jamais touché, volontairement.
"""
import configparser, os, shutil, sqlite3, subprocess, sys, tempfile, time
from pathlib import Path

DIR = Path(__file__).resolve().parent
TARGET = DIR / "profile"
WIN = os.name == "nt"
HOME = Path.home()
APPDATA = Path(os.environ.get("APPDATA", HOME / "AppData/Roaming"))

FIREFOX_FAMILY = {  # nom -> dossiers contenant profiles.ini
    "Firefox":   [APPDATA / "Mozilla/Firefox"] if WIN else [HOME / ".config/mozilla/firefox", HOME / ".mozilla/firefox",
                  HOME / ".var/app/org.mozilla.firefox/.mozilla/firefox", HOME / "snap/firefox/common/.mozilla/firefox",
                  HOME / "Library/Application Support/Firefox"],
    "LibreWolf": [APPDATA / "librewolf"] if WIN else [HOME / ".librewolf", HOME / ".config/librewolf/librewolf",
                  HOME / ".var/app/io.gitlab.librewolf-community/.librewolf"],
    "Waterfox":  [APPDATA / "Waterfox"] if WIN else [HOME / ".waterfox"],
    "Floorp":    [APPDATA / "Floorp"] if WIN else [HOME / ".floorp"],
    "Zen":       [APPDATA / "zen"] if WIN else [HOME / ".zen"],
}
CHROMIUM = {  # détectés seulement pour prévenir l'utilisateur
    "Chrome": ["Google/Chrome", "google-chrome"], "Edge": ["Microsoft/Edge", "microsoft-edge"],
    "Brave": ["BraveSoftware/Brave-Browser", "BraveSoftware/Brave-Browser"], "Opera": ["Opera Software/Opera Stable", "opera"],
}


def find_profiles():
    found = []
    for browser, roots in FIREFOX_FAMILY.items():
        for root in roots:
            ini = root / "profiles.ini"
            if not ini.is_file():
                continue
            cp = configparser.ConfigParser(strict=False, interpolation=None)
            cp.read(ini, encoding="utf-8")
            for sec in cp.sections():
                if not sec.startswith("Profile") or "Path" not in cp[sec]:
                    continue
                p = cp[sec]["Path"]
                path = (root / p) if cp[sec].get("IsRelative", "1") == "1" else Path(p)
                db = path / "cookies.sqlite"
                if db.is_file() and path.resolve() not in (TARGET.resolve(), (DIR / "profile-proxy").resolve()):
                    found.append((browser, cp[sec].get("Name", path.name), db))
    return found


def chromium_present():
    base = Path(os.environ.get("LOCALAPPDATA", "")) if WIN else HOME / ".config"
    return [n for n, (w, l) in CHROMIUM.items() if (base / (w if WIN else l)).is_dir()]


def venator_running():
    needle = str(TARGET)
    try:
        if WIN:
            out = subprocess.run(["powershell", "-NoProfile", "-Command",
                                  "Get-CimInstance Win32_Process | % CommandLine"],
                                 capture_output=True, text=True).stdout
        else:
            out = subprocess.run(["ps", "-eo", "args"], capture_output=True, text=True).stdout
    except OSError:
        return False
    return any(needle in l and "import-cookies" not in l for l in out.splitlines())


def count(db):
    with sqlite3.connect(db) as c:
        return c.execute("select count(*) from moz_cookies").fetchone()[0]


def merge(src_db):
    with tempfile.TemporaryDirectory() as tmp:  # copie : la base source est verrouillée si le navigateur tourne
        copy = Path(tmp) / "cookies.sqlite"
        for ext in ("", "-wal"):
            if Path(str(src_db) + ext).exists():
                shutil.copy2(str(src_db) + ext, str(copy) + ext)
        dst = TARGET / "cookies.sqlite"
        shutil.copy2(dst, str(dst) + ".bak")
        c = sqlite3.connect(dst)
        try:
            c.execute("attach ? as src", (str(copy),))
            src_cols = {r[1] for r in c.execute("pragma src.table_info(moz_cookies)")}
            cols = ",".join(r[1] for r in c.execute("pragma main.table_info(moz_cookies)")
                            if r[1] != "id" and r[1] in src_cols)
            n = c.execute(f"insert or replace into main.moz_cookies({cols}) select {cols} from src.moz_cookies").rowcount
            c.commit()
            c.execute("detach src")
        finally:
            c.close()
        return n


def main():
    if not (TARGET / "cookies.sqlite").is_file():
        sys.exit("Profil Venator introuvable : lancez Venator une fois (mode normal), fermez-le, puis relancez ce script.")

    profiles = find_profiles()
    others = chromium_present()
    if others:
        print(f"Note : {', '.join(others)} détecté(s) — cookies chiffrés, import impossible.")
        print("       Astuce : connectez-vous à vos sites depuis Venator directement.\n")
    if not profiles:
        sys.exit("Aucun navigateur de la famille Firefox trouvé (Firefox, LibreWolf, Waterfox, Floorp, Zen).")

    print("Profils trouvés :")
    for i, (b, name, db) in enumerate(profiles, 1):
        print(f"  {i}. {b} — {name}  ({count(db)} cookies)")
    choice = input(f"Numéro du profil à importer [1-{len(profiles)}, Entrée = 1, t = tous] : ").strip().lower() or "1"
    chosen = profiles if choice == "t" else [profiles[int(choice) - 1]]

    if venator_running():
        print("Fermez Venator pour continuer…")
        while venator_running():
            time.sleep(1)

    for b, name, db in chosen:
        print(f"{b} — {name} : {merge(db)} cookies importés.")
    print(f"Total dans Venator : {count(TARGET / 'cookies.sqlite')} (sauvegarde : profile/cookies.sqlite.bak)")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, IndexError):
        print("Choix invalide.")
    except KeyboardInterrupt:
        pass
    if WIN:
        input("\nEntrée pour fermer…")
