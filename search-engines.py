#!/usr/bin/env python3
"""Venator — moteurs de recherche du navigateur (search.json.mozlz4).
Masque Google/Bing/Qwant, ajoute Brave Search + SearXNG, met Brave par défaut.
Usage : search-engines.py <dossier_profil>   (navigateur fermé)"""
import sys, os, json, struct, hashlib, base64

HIDE = {"google", "bing", "qwant"}
SEARXNG = "https://searx.tiekoetter.com"   # instance SearXNG (modifiable)
ADD = [
    ("Brave Search", "brave", "https://search.brave.com/search?q={searchTerms}",
     "https://search.brave.com/api/suggest?q={searchTerms}", "https://search.brave.com/favicon.ico"),
    ("SearXNG", "searxng", SEARXNG + "/search?q={searchTerms}", None, SEARXNG + "/favicon.ico"),
]
DEFAULT = "Brave Search"
DISCLAIMER = ("By modifying this file, I agree that I am doing so only within $appName itself, using official, "
              "user-driven search engine selection processes, and in a way which does not circumvent user consent. "
              "I acknowledge that attempts to circumvent this process will result in the search engine being reset.")

def lz4_dec(src, size):
    out, i = bytearray(), 0
    while i < len(src):
        tok = src[i]; i += 1
        n = tok >> 4
        if n == 15:
            while True:
                b = src[i]; i += 1; n += b
                if b != 255: break
        out += src[i:i+n]; i += n
        if i >= len(src): break
        off = src[i] | src[i+1] << 8; i += 2
        m = tok & 15
        if m == 15:
            while True:
                b = src[i]; i += 1; m += b
                if b != 255: break
        m += 4
        for _ in range(m): out.append(out[-off])
    return bytes(out[:size])

def lz4_enc(data):  # un seul bloc de littéraux : LZ4 valide, sans dépendance
    n, hdr = len(data), bytearray()
    if n < 15: hdr.append(n << 4)
    else:
        hdr.append(0xF0); r = n - 15
        while r >= 255: hdr.append(255); r -= 255
        hdr.append(r)
    return bytes(hdr) + data

def vhash(profile, name):
    s = os.path.basename(os.path.normpath(profile)) + name + DISCLAIMER.replace("$appName", "Firefox")
    return base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()

prof = sys.argv[1]
path = os.path.join(prof, "search.json.mozlz4")
if not os.path.exists(path): sys.exit(0)  # profil pas encore initialisé par le navigateur
raw = open(path, "rb").read()
assert raw[:8] == b"mozLz40\0"
size = struct.unpack("<I", raw[8:12])[0]
j = json.loads(lz4_dec(raw[12:], size))

names = set()
for e in j["engines"]:
    eid = (e.get("id") or e.get("_name", "")).lower()
    names.add(e.get("_name"))
    if any(h in eid or h in e.get("_name", "").lower() for h in HIDE):
        e.setdefault("_metaData", {})["hidden"] = True

for name, alias, url, sugg, icon in ADD:
    if name in names: continue
    urls = [{"params": [], "rels": [], "template": url}]
    if sugg: urls.append({"params": [], "rels": [], "template": sugg, "type": "application/x-suggestions+json"})
    j["engines"].append({"id": alias, "_name": name, "_loadPath": "[user]", "_iconMapObj": {"16": icon},
                         "_metaData": {"alias": "@" + alias}, "_urls": urls, "_orderHint": None,
                         "_telemetryId": None, "_filesToTrack": [], "_definedAliases": [], "_isAppProvided": False})

eng = next(e for e in j["engines"] if e["_name"] == DEFAULT)
md = j.setdefault("metaData", {})
for k in ("defaultEngineId", "privateDefaultEngineId"):
    md[k] = eng["id"]; md[k + "Hash"] = vhash(prof, eng["id"])
data = json.dumps(j, separators=(",", ":")).encode()
open(path, "wb").write(b"mozLz40\0" + struct.pack("<I", len(data)) + lz4_enc(data))
print("Moteurs mis à jour :", prof)
