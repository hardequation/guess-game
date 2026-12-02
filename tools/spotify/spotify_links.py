# -*- coding: utf-8 -*-
"""Поиск прямых ссылок на треки Spotify для колоды «Диско-телешоу».
Вход:  songs_for_spotify.csv  (sheet,row,song,artist,year)
Выход: spotify_results.csv    (+ статус: точно / проверить / не найдено)
Нужны Client ID и Client Secret приложения Spotify (см. README.txt).
Только стандартная библиотека Python, ничего ставить не нужно.
Можно прерывать и запускать снова — найденное пропускается.
"""
import base64, csv, difflib, json, os, re, sys, time, traceback
import urllib.parse, urllib.request, urllib.error

os.chdir(os.path.dirname(os.path.abspath(__file__)))
IN, OUT, KEYS = "songs_for_spotify.csv", "spotify_results.csv", "keys.txt"
MARKET = "DE"
FIELDS = ["sheet", "row", "song", "artist", "year", "status", "url",
          "found_title", "found_artist", "album", "album_year"]
BAD = ["remix", "live", "karaoke", "instrumental", "cover", "sped up", "slowed",
       "acoustic", "minus", "минус", "remake", "rework", "edit", "version", "версия", "ремикс"]

TR = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
              ["a","b","v","g","d","e","e","zh","z","i","y","k","l","m","n","o","p","r","s","t",
               "u","f","h","ts","ch","sh","sch","","y","","e","yu","ya"]))


def norm(s):
    s = (s or "").lower().replace("ё", "е")
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s)
    s = re.split(r" - |feat\.|ft\.|featuring", s)[0]
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def translit(s):
    return "".join(TR.get(c, c) for c in s)


def sim(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return 0.0
    r = max(difflib.SequenceMatcher(None, a, b).ratio(),
            difflib.SequenceMatcher(None, translit(a), translit(b)).ratio())
    return r


def main_artist(a):
    return re.split(r" feat\.| ft\.| & | и | x | при участии|,", a, flags=re.I)[0].strip()


def artist_ok(ours, track_artists):
    o = norm(ours)
    for ta in track_artists:
        t = norm(ta)
        if not t:
            continue
        if t in o or o in t or translit(t) in translit(o) or translit(o) in translit(t):
            return True
        if sim(main_artist(ours), ta) > 0.8:
            return True
    return False


def load_keys():
    cid = os.environ.get("SPOTIFY_CLIENT_ID")
    sec = os.environ.get("SPOTIFY_CLIENT_SECRET")
    if (not cid or not sec) and os.path.exists(KEYS):
        lines = [l.strip() for l in open(KEYS, encoding="utf-8") if l.strip()]
        if len(lines) >= 2:
            cid, sec = lines[0], lines[1]
    if not cid or not sec:
        print("Вставьте ключи из Spotify Developer Dashboard (см. README.txt).")
        cid = input("Client ID: ").strip()
        sec = input("Client Secret: ").strip()
        with open(KEYS, "w", encoding="utf-8") as f:
            f.write(cid + "\n" + sec + "\n")
    return cid, sec


class Spotify:
    def __init__(self, cid, sec):
        self.cid, self.sec, self.token, self.exp = cid, sec, None, 0

    def auth(self):
        data = urllib.parse.urlencode({"grant_type": "client_credentials"}).encode()
        req = urllib.request.Request("https://accounts.spotify.com/api/token", data=data)
        req.add_header("Authorization", "Basic " + base64.b64encode(f"{self.cid}:{self.sec}".encode()).decode())
        with urllib.request.urlopen(req, timeout=20) as r:
            j = json.load(r)
        self.token, self.exp = j["access_token"], time.time() + j.get("expires_in", 3600) - 60

    def search(self, q):
        if not self.token or time.time() > self.exp:
            self.auth()
        url = "https://api.spotify.com/v1/search?" + urllib.parse.urlencode(
            {"q": q, "type": "track", "limit": 10, "market": MARKET})
        for attempt in range(6):
            req = urllib.request.Request(url, headers={"Authorization": "Bearer " + self.token})
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    return json.load(r).get("tracks", {}).get("items", [])
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    wait = int(e.headers.get("Retry-After", "5")) + 1
                    print(f"   лимит Spotify, жду {wait} с...")
                    time.sleep(min(wait, 120))
                elif e.code == 401:
                    self.auth()
                elif e.code == 403:
                    raise SystemExit("Spotify ответил 403: доступ запрещён. Для режима разработчика "
                                     "нужен аккаунт Spotify Premium у владельца приложения (см. README.txt).")
                else:
                    time.sleep(2 * (attempt + 1))
            except Exception:
                time.sleep(2 * (attempt + 1))
        return []


def score(row, t):
    title_s = sim(row["song"], t["name"])
    a_ok = artist_ok(row["artist"], [a["name"] for a in t.get("artists", [])])
    name_l = t["name"].lower()
    bad = any(b in name_l and b not in row["song"].lower() for b in BAD)
    y = (t.get("album", {}).get("release_date") or "0")[:4]
    y = int(y) if y.isdigit() else 0
    s = title_s * 2 + (1.5 if a_ok else 0) - (1.0 if bad else 0)
    if y and abs(y - int(row["year"])) <= 1:
        s += 0.5
    if t.get("album", {}).get("album_type") == "compilation":
        s -= 0.2
    s += t.get("popularity", 0) / 500  # лёгкий перевес у известной версии
    return s, title_s, a_ok, bad, y


def find(sp, row):
    queries = [f'track:"{row["song"]}" artist:"{main_artist(row["artist"])}"',
               f'{row["song"]} {main_artist(row["artist"])}']
    best = None
    for q in queries:
        for t in sp.search(q):
            sc = score(row, t)
            if not best or sc[0] > best[0][0]:
                best = (sc, t)
        if best and best[0][1] >= 0.9 and best[0][2] and not best[0][3]:
            break
        time.sleep(0.1)
    if not best:
        return {"status": "не найдено"}
    (s, title_s, a_ok, bad, y), t = best
    status = "точно" if (title_s >= 0.9 and a_ok and not bad) else (
        "проверить" if title_s >= 0.6 else "не найдено")
    return {"status": status, "url": t["external_urls"]["spotify"] if status != "не найдено" else "",
            "found_title": t["name"], "found_artist": ", ".join(a["name"] for a in t["artists"]),
            "album": t["album"]["name"], "album_year": y or ""}


def main():
    rows = list(csv.DictReader(open(IN, encoding="utf-8-sig")))
    done = {}
    if os.path.exists(OUT):
        for r in csv.DictReader(open(OUT, encoding="utf-8-sig")):
            if r["status"] in ("точно", "проверить", "отклонено"):
                done[(r["sheet"], r["row"])] = r
    sp = Spotify(*load_keys())
    sp.auth()
    print(f"Песен: {len(rows)}, уже найдено ранее: {len(done)}")
    results = []
    for i, r in enumerate(rows, 1):
        key = (r["sheet"], r["row"])
        if key in done:
            results.append(done[key]); continue
        res = dict(r); res.update(find(sp, r))
        results.append(res)
        print(f"[{i}/{len(rows)}] {res['status']:10} {r['song']} — {r['artist']}"
              + (f"  →  {res.get('found_title')} / {res.get('found_artist')}" if res['status'] == 'проверить' else ""))
        if i % 20 == 0:
            save(results + rows[i:])
    save(results)
    from collections import Counter
    c = Counter(r["status"] for r in results)
    print(f"\nГотово. Точно: {c['точно']}, проверить: {c['проверить']}, не найдено: {c['не найдено']}")
    print(f"Файл с результатом: {os.path.abspath(OUT)} — пришлите его в чат.")


def save(rows):
    with open(OUT, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            d = {k: r.get(k, "") for k in FIELDS}
            d["status"] = r.get("status") or "не найдено"
            w.writerow(d)


try:
    main()
except SystemExit as e:
    print(e)
except urllib.error.HTTPError as e:
    print(f"Ошибка Spotify {e.code}: {e.read()[:300]!r}\nПроверьте Client ID / Secret (файл keys.txt можно удалить и ввести заново).")
except Exception:
    traceback.print_exc()
