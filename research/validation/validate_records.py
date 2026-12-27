"""Second, independent validation of every published draw.

Shares no code with the site: reads the raw CSVs and lib/data/*.json, applies
rule tables typed here from the games' published histories, and compares.
Exit code 1 on any failure.   python research/validation/validate_records.py
"""
import collections, csv, datetime as dt, json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW, PUB = ROOT / "data", ROOT / "lib" / "data"
# (first draw date, white pool, special pool)
PB = [("1992-04-22", 45, 45), ("1997-11-05", 49, 42), ("2002-10-09", 53, 42), ("2005-08-31", 55, 42),
      ("2009-01-07", 59, 39), ("2012-01-18", 59, 35), ("2015-10-07", 69, 26)]
MM = [("2002-05-17", 52, 52), ("2005-06-24", 56, 46), ("2013-10-22", 75, 15), ("2017-10-31", 70, 25), ("2025-04-08", 70, 24)]
CODE = {"m": "morning", "d": "midday", "e": "evening", "n": "night", "o": "other"}
fail, warn = collections.Counter(), collections.Counter()
examples = collections.defaultdict(list)


def bad(kind, what):
    fail[kind] += 1
    examples[kind].append(what)


def iso(s):
    m = re.fullmatch(r"(\d\d)-(\d\d)-(\d{4})", s.strip())
    try:
        return dt.date(int(m[3]), int(m[2]), int(m[1])).isoformat() if m else None
    except ValueError:
        return None


def era(table, d):
    return next((e for e in reversed(table) if d >= e[0]), None)


def raw_rows(path, n):
    with open(path, encoding="utf-8", newline="") as f:
        for r in csv.reader(f):
            if r and re.match(r"\d", r[0].strip()):
                yield r


today, total, games = dt.date.today().isoformat(), 0, 0
for path in sorted(RAW.glob("*/*.csv")):
    st, name = path.parent.name, path.stem
    ball = name in ("powerball", "megamillions")
    game = name if ball else f"{st}-{name}"
    raw = collections.Counter()
    for r in raw_rows(path, 0):
        d = iso(r[0])
        if not d or d > today:
            bad("bad or future date", (game, r)); continue
        if ball:
            w, s = [x.strip() for x in r[1:6]], r[6].strip()
            e = era(PB if name == "powerball" else MM, d)
            if not e or not all(re.fullmatch(r"\d{1,2}", x) for x in w + [s]):
                bad("malformed ball row", (game, r)); continue
            w = tuple(sorted(map(int, w)))
            if len(set(w)) != 5 or w[0] < 1 or w[4] > e[1] or not 1 <= int(s) <= e[2]:
                bad("ball outside the matrix of its era", (game, r)); continue
            raw[(d, "", w + (int(s),))] += 1
        else:
            n = int(name[-1])
            v = [x.strip() for x in r[2:2 + n]]
            if len(v) != n or not all(re.fullmatch(r"\d", x) for x in v) or any(x.strip() for x in r[2 + n:]):
                bad("malformed digit row", (game, r)); continue
            if r[1].strip().lower() not in CODE.values() or r[1].strip().lower() == "other":
                bad("unknown stream", (game, r)); continue
            raw[(d, r[1].strip().lower(), "".join(v))] += 1
    doc = json.loads((PUB / f"{game}.json").read_text(encoding="utf-8"))
    rows = doc if isinstance(doc, list) else doc.get("d") or doc.get("draws") or doc.get("rows")
    pub, order = collections.Counter(), []
    for x in rows:
        if isinstance(x, str):
            d, c, v = x.split("|")
            pub[(d, CODE[c], v)] += 1
        else:
            d = x["date"]
            pub[(d, "", tuple(sorted(x["whites"])) + (x["special"],))] += 1
        order.append(d)
    if order != sorted(order):
        bad("published rows not in date order", game)
    for k, c in raw.items():
        if c > 1: bad("exact duplicate", (game, k, c))
    for k in (raw - pub): bad("in the raw file but not published (or changed, e.g. a lost leading zero)", (game, k))
    for k in (pub - raw): bad("published but not in the raw file", (game, k))
    per = collections.Counter(k[:2] for k in raw)
    warn["dates with two different results in one stream"] += sum(c > 1 for c in per.values())
    if ball and any(c > 1 for c in per.values()): bad("two ball draws on one date", game)
    total += sum(pub.values()); games += 1

meta = json.loads((PUB / "meta.json").read_text(encoding="utf-8"))
q = json.loads((PUB / "quality.json").read_text(encoding="utf-8"))
print(json.dumps({"files": games, "records": total, "failures": dict(fail), "examples": {k: [str(x) for x in v[:5]] for k, v in examples.items()},
                  "review": dict(warn), "typescript_records": q["totals"].get("records"), "typescript_failures": q["totals"].get("hardFailures")}, indent=1))
sys.exit(1 if fail or q["totals"].get("records") != total else 0)
