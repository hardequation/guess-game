#!/usr/bin/env python3
"""
Проверка годов выхода песен по базе MusicBrainz (без Spotify).

Запуск:
    python3 check_years.py "Русские песни.xlsx"
    (можно и .csv: колонки Песня, Исполнитель, Год — как в таблице)

Результат: файл years_check.csv рядом со скриптом.
Нужен только Python 3.8+, сторонние библиотеки не нужны.
Скорость: ~1 песня в секунду (правило MusicBrainz), 738 песен ≈ 15 минут.
"""
import csv, json, re, sys, time, unicodedata, zipfile
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET

UA = "DiscoTVQuizYearCheck/1.0 (personal party game)"
OUT = "years_check.csv"


# ---------- чтение таблицы ----------
def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def read_xlsx(path):
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
    sheet = sorted(n for n in z.namelist() if n.startswith("xl/worksheets/sheet"))[0]
    root = ET.fromstring(z.read(sheet))
    rows = []
    for r in root.iter("{%s}row" % ns["m"]):
        vals = {}
        for c in r.findall("m:c", ns):
            i = col_index(c.get("r"))
            t = c.get("t")
            v = c.find("m:v", ns)
            if t == "s" and v is not None:
                val = shared[int(v.text)]
            elif t == "inlineStr":
                val = "".join(x.text or "" for x in c.iter("{%s}t" % ns["m"]))
            else:
                val = v.text if v is not None else ""
            vals[i] = val
        rows.append((int(r.get("r")), [vals.get(i, "") for i in range(3)]))
    return rows


def read_csv(path):
    with open(path, encoding="utf-8-sig") as f:
        return [(i + 1, (row + ["", "", ""])[:3]) for i, row in enumerate(csv.reader(f))]


def read_table(path):
    rows = read_xlsx(path) if path.lower().endswith(".xlsx") else read_csv(path)
    out = []
    for n, (title, artist, year) in rows:
        if not title or title.strip().lower() == "песня":
            continue
        try:
            y = int(float(year))
        except ValueError:
            y = None
        out.append((n, title.strip(), artist.strip(), y))
    return out


# ---------- нормализация ----------
def norm(s):
    s = unicodedata.normalize("NFKC", s).lower().replace("ё", "е")
    s = re.sub(r"\(.*?\)|\[.*?\]", " ", s)          # (18+), (feat. …), (Remix)
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def main_artist(artist):
    # «Баста и Guf», «T-Fest и Скриптонит», «A, B и C», «X feat. Y» → первый
    a = re.split(r"\s+(?:и|&|feat\.?|ft\.?|vs\.?|x)\s+|,", artist, flags=re.I)[0]
    a = re.sub(r"\(.*?\)", "", a)
    return a.strip()


def artist_ok(table_artist, credit):
    t, c = norm(main_artist(table_artist)), norm(credit)
    return bool(t) and (t in c or c in t)


# ---------- MusicBrainz ----------
_last = [0.0]


def mb_search(title, artist):
    q = 'recording:"%s" AND artist:"%s"' % (title.replace('"', ""), main_artist(artist).replace('"', ""))
    url = "https://musicbrainz.org/ws/2/recording/?" + urllib.parse.urlencode(
        {"query": q, "fmt": "json", "limit": 25})
    for attempt in range(4):
        wait = 1.1 - (time.time() - _last[0])
        if wait > 0:
            time.sleep(wait)
        _last[0] = time.time()
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r).get("recordings", [])
        except Exception as e:  # 503 = слишком часто, ждём
            time.sleep(3 * (attempt + 1))
            err = e
    raise err


def best_year(title, artist):
    recs = mb_search(title, artist)
    nt = norm(title)
    years, ids, hits = [], [], 0
    for r in recs:
        if r.get("score", 0) < 80:
            continue
        credit = "".join(a.get("name", "") + a.get("joinphrase", "") for a in r.get("artist-credit", []))
        if norm(r.get("title", "")) != nt or not artist_ok(artist, credit):
            continue
        hits += 1
        d = r.get("first-release-date") or ""
        if re.match(r"\d{4}", d):
            years.append(int(d[:4]))
            ids.append(r["id"])
    if not years:
        return None, hits, ""
    y = min(years)
    return y, hits, "https://musicbrainz.org/recording/" + ids[years.index(y)]


# ---------- main ----------
def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    songs = read_table(sys.argv[1])
    print(f"Песен в таблице: {len(songs)}")
    stats = {"OK": 0, "DIFF": 0, "NOTFOUND": 0, "ERROR": 0}
    with open(OUT, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["row", "title", "artist", "table_year", "mb_year", "status", "matches", "musicbrainz"])
        for i, (n, title, artist, y) in enumerate(songs, 1):
            try:
                mb, hits, link = best_year(title, artist)
                status = "NOTFOUND" if mb is None else ("OK" if mb == y else "DIFF")
            except Exception as e:
                mb, hits, link, status = None, 0, str(e)[:80], "ERROR"
            stats[status] += 1
            w.writerow([n, title, artist, y, mb or "", status, hits, link])
            f.flush()
            print(f"[{i}/{len(songs)}] {status:8} {title} — {artist}: таблица {y}, MB {mb}")
    print("\nГотово:", stats, "→", OUT)


if __name__ == "__main__":
    main()
