"""Recomputes the site's statistics with SciPy, statsmodels, NumPy and pandas.

Needs: scipy, statsmodels, numpy, pandas (not used by the site itself).
  npx tsx research/validation/dump_ts.ts > .cache/ts_dump.json
  python research/validation/crosscheck.py
Prints one line per function checked; exit code 1 on any mismatch.
"""
import collections, itertools, json, math, pathlib, sys
import numpy as np
from scipy import optimize, special, stats
from statsmodels.stats.multitest import multipletests
from statsmodels.stats.proportion import proportion_confint

ROOT = pathlib.Path(__file__).resolve().parents[2]
PUB = ROOT / "lib" / "data"
T = json.loads((ROOT / ".cache" / "ts_dump.json").read_text(encoding="utf-8"))
CODE = {"m": "morning", "d": "midday", "e": "evening", "n": "night", "o": "other"}
res = []


def check(name, pairs, rel=1e-6, abs_=1e-12):
    n, worst, bad = 0, 0.0, 0
    for got, want in pairs:
        n += 1
        if isinstance(want, (int, float, np.number)) and not isinstance(want, bool):
            d = abs(got - want); worst = max(worst, d / max(abs(want), 1e-300) if want else d)
            bad += not (d <= max(abs_, rel * abs(want)))
        else:
            bad += got != want
    res.append((name, n, bad, worst))


# ── lib/stats ──────────────────────────────────────────────────────
check("lnGamma", ((v, special.gammaln(x)) for x, v in T["lnGamma"]), 1e-9, 1e-9)
check("binomLogPmf", ((v if v is not None else -math.inf, stats.binom.logpmf(*a)) for a, v in T["binomLogPmf"]), 1e-7)
check("binomTestTwoSided", ((v, stats.binomtest(a[0], a[1], a[2]).pvalue) for a, v in T["binomTest"]))
check("wilsonInterval", ((v[k], w) for a, v in T["wilson"] for k, w in zip(("lo", "hi"), proportion_confint(a[0], a[1], method="wilson"))), 1e-9, 1e-9)
check("compareRate", (p for a, v in T["compareRate"] for p in ((v["pValue"], stats.binomtest(*a).pvalue), (v["z"], (a[0] / a[1] - a[2]) / math.sqrt(a[2] * (1 - a[2]) / a[1])), (v["ratio"], a[0] / a[1] / a[2]))))
check("gammaQ", ((v, special.gammaincc(*a)) for a, v in T["gammaQ"]))
check("chiSquareSf", ((v, stats.chi2.sf(*a)) for a, v in T["chi2sf"]))
check("chiSquareCritical", ((v, stats.chi2.isf(*a)) for a, v in T["chi2crit"]))
check("noncentralChiSquareSf", ((v, stats.ncx2.sf(*a)) for a, v in T["ncx2sf"]), 1e-6, 1e-9)


def mde(n, df):
    c = stats.chi2.isf(0.05, df)
    return math.sqrt(optimize.brentq(lambda l: stats.ncx2.sf(c, df, l) - 0.8, 0.01, 500) / n)


check("minimumDetectableW", ((v, mde(*a)) for a, v in T["mdeW"]), 1e-4)
check("pearsonStatistic", [(T["pearson"][0], stats.chisquare([12, 8, 10, 14, 6]).statistic)])
check("holmAdjust", zip(T["holm"], multipletests(T["ps"], method="holm")[1]))
check("bhAdjust", zip(T["bh"], multipletests(T["ps"], method="fdr_bh")[1]))


def mulberry(seed, n):  # 32-bit reference arithmetic
    out, a = [], seed
    imul = lambda x, y: (x * y) & 0xFFFFFFFF
    for _ in range(n):
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = imul(a ^ (a >> 15), a | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        out.append(((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296)
    return out


check("mulberry32", zip(T["rng"], mulberry(42, 5)))


# ── lib/analytics, recomputed from the published draws ─────────────
def load(game):
    rows = json.loads((PUB / f"{game}.json").read_text(encoding="utf-8"))["rows"]
    out = [r.split("|") for r in rows]
    return [r[0] for r in out], np.array([CODE[r[1]] for r in out]), np.array([[int(c) for c in r[2]] for r in out])


def ngaps(D):  # draws since each digit last appeared; all when never
    n = len(D)
    return [n - 1 - int(np.flatnonzero((D == v).any(1))[-1]) if (D == v).any() else n for v in range(10)]


def gapdist(D):
    c = collections.Counter()
    for v in range(10):
        c.update(np.diff(np.flatnonzero((D == v).any(1))).tolist())
    return {str(k): n for k, n in c.items()}


def boxtype(d, P):
    s = sorted(collections.Counter(d).values(), reverse=True)
    if P == 3: return {1: "single", 2: "double", 3: "triple"}[s[0]]
    return "quad" if s[0] == 4 else "triple" if s[0] == 3 else "double-double" if s[:2] == [2, 2] else "single-double" if s[0] == 2 else "no-match"


root = lambda n: 0 if n == 0 else 9 if n % 9 == 0 else n % 9
A = collections.defaultdict(list)
SPACE = {P: collections.Counter(boxtype(d, P) for d in itertools.product(range(10), repeat=P)) for P in (3, 4)}
data = {}
for f in sorted(PUB.glob("*-pick[34].agg.json")):
    game = f.name[:-9]
    dates, streams, D = data[game] = load(game)
    P = D.shape[1]
    agg = json.loads(f.read_text(encoding="utf-8"))
    agg = agg.get("streams", agg.get("data", agg))
    for key, a in agg.items():
        if not isinstance(a, dict) or "freqByPosition" not in a: continue
        m = np.ones(len(D), bool) if key == "combined" else streams == key
        X = D[m]; ds = [d for d, k in zip(dates, m) if k]
        cnt = lambda it: {str(k): v for k, v in collections.Counter(it).items()}
        A["digitFrequencyByPosition"] += [(p["counts"], np.bincount(X[:, p["position"]], minlength=10).tolist()) for p in a["freqByPosition"]]
        A["digitFrequencyAcrossPositions"].append((a["allPositions"], np.bincount(X.ravel(), minlength=10).tolist()))
        A["sumDistribution"].append((a["sums"], cnt(X.sum(1).tolist())))
        A["rootSumDistribution"].append((a["rootDist"], cnt(root(s) for s in X.sum(1).tolist())))
        types = collections.Counter(boxtype(d, P) for d in X.tolist())
        space = SPACE[P]
        A["boxTypeBreakdown"] += [((b["count"], round(b["expected"], 9)), (types[b["type"]], round(space[b["type"]] / 10**P, 9))) for b in a["boxTypes"]]
        mx = collections.Counter(max(collections.Counter(d).values()) for d in X.tolist())
        A["shapeCounts"].append((a["shapes"], {"all_diff": mx[1], "double": mx[2], "triple": mx[3], "quad": mx[4]}))
        A["currentGapsPerValue"].append((a["gaps"], ngaps(X)))
        A["gapDistribution"].append((a["gapDist"], gapdist(X)))
        yrs = np.array([int(d[:4]) for d in ds])
        A["perYearCoverage"].append((a["coverageYear"], [{"year": int(y), "unique": len(np.unique(X[yrs == y])), "draws": int((yrs == y).sum())} for y in sorted(set(yrs.tolist()))]))
        firsts = sorted(int(np.flatnonzero((X == v).any(1))[0]) for v in range(10) if (X == v).any())
        A["cumulativeUniqueCoverage"].append((a["coverageCum"], [int(k) for k in np.searchsorted(firsts, np.arange(len(X)), side="right")]))
for k, v in A.items(): check(k, v)

for t in T["digits"]:
    _, _, D = data[t["game"]]; P = D.shape[1]; probe = np.array(t["probe"])
    S = [set(d) for d in D.tolist()]
    M = np.zeros((10, 10), int)
    for d in D.tolist():
        for a, b in {(min(x, y), max(x, y)) for x, y in itertools.combinations(d, 2)}: M[a, b] += 1
    check(f"pairFrequency {t['game']}", [(t["pairs"], M.tolist())])
    check(f"rollingDigitFrequency {t['game']}", [(t["rolling"], np.bincount(D[-300:].ravel(), minlength=10).tolist())])
    ov = [len(a & b) for a, b in zip(S, S[1:])]
    c = t["carry"]
    combos = [set(x) for x in itertools.product(range(10), repeat=P)]
    pa = np.array([[v in s for v in range(10)] for s in combos]).mean(0)  # exact, by enumeration
    check(f"carryoverAnalysis {t['game']}", [(c["meanOverlap"], float(np.mean(ov))), (c["expectedOverlap"], float((pa * pa).sum())), (c["distribution"], {str(k): v for k, v in collections.Counter(ov).items()})]
          + [(b["carryRate"], sum(b["digit"] in x and b["digit"] in y for x, y in zip(S, S[1:])) / sum(b["digit"] in x for x in S[:-1])) for b in c["byDigit"]])
    mir = [{(v + 5) % 10 for v in s} for s in S]
    hitp = {k: np.mean([any(v < k for v in s) for s in combos]) for k in range(1, P + 1)}  # exact, by enumeration
    m = t["mirror"]
    check(f"mirrorCarryover {t['game']}", [(m["observedRate"], float(np.mean([bool(a & b) for a, b in zip(mir, S[1:])]))), (m["expectedRate"], float(np.mean([hitp[len(s)] for s in S[:-1]])))])
    ds = data[t["game"]][0]
    st = np.flatnonzero((D == probe).all(1)); bx = np.flatnonzero((np.sort(D, 1) == np.sort(probe)).all(1))
    check(f"numberLookup {t['game']}", [(t["lookup"], {"straight": len(st), "box": len(bx), "lastS": ds[st[-1]], "lastB": ds[bx[-1]], "sum": int(probe.sum()), "root": root(int(probe.sum()))})])
    k = t["check"]
    check(f"checkDigits {t['game']}", [(k["straight"], len(st)), (k["box"], len(bx)), (k["pct"], float((D.sum(1) < probe.sum()).mean()))] + [(x["count"], int((D == x["digit"]).sum())) for x in k["per"]])
check("digitalRoot", ((v, root(n)) for n, v in enumerate(T["digitalRoot"])))

# ── ball games ─────────────────────────────────────────────────────
for g in ("powerball", "megamillions"):
    doc = json.loads((PUB / f"{g}.json").read_text(encoding="utf-8")); rows = doc if isinstance(doc, list) else doc["draws"]
    agg = json.loads((PUB / f"{g}.agg.json").read_text(encoding="utf-8"))
    cur = rows[-1]["era"]; W = np.array([r["whites"] for r in rows if r["era"] == cur]); R = np.array([r["special"] for r in rows if r["era"] == cur])
    lst = [v for v in agg.values() if isinstance(v, list) and len(v) > 20 and all(isinstance(x, int) for x in v)]
    wc = np.bincount(W.ravel()).tolist(); rc = np.bincount(R).tolist()
    pad = lambda v: any(l[:len(v)] == v and not any(l[len(v):]) for l in lst)
    check(f"whiteFrequency / redFrequency {g}", [(pad(wc), True), (pad(rc), True), (agg["currentCount"], len(W)), (agg["fullCount"], len(rows))])
    for t in json.loads((PUB / "randomness.json").read_text(encoding="utf-8"))["tests"]:
        if t["game"] == g and t["family"] == "special-ball" and t["p"] is not None:
            sp = [r["special"] for r in rows if t["from"] <= r["date"] <= t["to"]]
            r = stats.chisquare(np.bincount(sp, minlength=int(t["scope"].split("–")[-1]) + 1)[1:])
            check(f"observatory {t['id']}", [(t["statistic"], r.statistic), (t["p"], r.pvalue)], 1e-4, 1e-9)
    if g == "powerball":
        c = T["checkPb"]; w, s = c["probe"]; allw = np.array([r["whites"] for r in rows])
        five = (np.sort(allw, 1) == np.sort(w)).all(1)
        check("checkPowerball", [(x["count"], int((allw == x["n"]).sum())) for x in c["per"]] + [(c["five"], int(five.sum())), (c["red"], sum(r["special"] == s for r in rows)), (c["pct"], float((allw.sum(1) < sum(w)).mean()))])


# ── Formula Lab ────────────────────────────────────────────────────
def cands(steps, p):
    out, P = set(), len(p)
    for s in steps:
        src = s["sources"]; tgt = s.get("targets", src); c = list(p)
        if s["op"] == "anchor":
            out |= set(itertools.product(*[[p[i]] if i in src else range(10) for i in range(P)])); continue
        if s["op"] == "swap": tgt = src[::-1]; vals = [p[i] for i in src]
        elif s["op"] == "reverse": vals = [p[i] for i in src][::-1]
        elif s["op"] == "multiply_pair_2digit": vals = list(divmod(p[src[0]] * p[src[1]], 10))
        else: vals = [(p[i] + (5 if s["op"] == "mirror" else s["k"])) % 10 for i in src]
        for t, v in zip(tgt, vals): c[t] = v
        out.add(tuple(c))
    return out


for t in T["rules"]:
    D = [tuple(d) for d in data[t["game"]][2][-4000:].tolist()]; P = len(D[0]); r = t["result"]
    perms = lambda c: math.factorial(P) // math.prod(math.factorial(k) for k in collections.Counter(c).values())
    cs = [cands(t["rule"]["steps"], p) for p in D[:-1]]
    boxes = [{tuple(sorted(c)) for c in s} for s in cs]
    name = "backtestRule " + t["game"] + " " + "+".join(s["op"] for s in t["rule"]["steps"])
    check(name, [(r["transitions"], len(cs)), (r["straightHits"], sum(n in s for n, s in zip(D[1:], cs))), (r["boxHits"], sum(tuple(sorted(n)) in b for n, b in zip(D[1:], boxes))),
                 (r["straightChance"], np.mean([len(s) for s in cs]) / 10**P), (r["boxChance"], np.mean([sum(map(perms, b)) for b in boxes]) / 10**P)])

# ── Randomness observatory, every test ─────────────────────────────
obs = json.loads((PUB / "randomness.json").read_text(encoding="utf-8")); tests = obs["tests"]
O = collections.defaultdict(list); day = lambda s: np.datetime64(s)
for t in tests:
    if t["p"] is None or t["game"] in ("powerball", "megamillions"): continue
    dates, streams, D = data[t["game"]]
    m = streams == t["stream"]; ds = np.array(dates)[m]; X = D[m]
    u, inv, c = np.unique(ds, return_inverse=True, return_counts=True); k = c[inv] == 1; ds, X = ds[k], X[k]
    scope = t["id"].split("|")[-1]
    if t["family"] == "uniformity":
        r = stats.chisquare(np.bincount(X[:, int(scope) - 1], minlength=10)); stat, p = r.statistic, r.pvalue
    else:
        if t["family"] == "serial":
            i = int(scope) - 1; near = np.diff(ds.astype("datetime64[D]")).astype(int) <= obs["maxPairGapDays"]; a, b = X[:-1, i][near], X[1:, i][near]
        else:
            i, j = (int(v) - 1 for v in scope.split("-")); a, b = X[:, i], X[:, j]
        tab = np.zeros((10, 10)); np.add.at(tab, (a, b), 1)
        r = stats.chi2_contingency(tab, correction=False); stat, p = r.statistic, r.pvalue
    O[t["family"]] += [(t["statistic"], stat), (t["p"], p)]
for k, v in O.items(): check(f"observatory {k} (statistic, p)", v, 1e-4, 1e-9)
run = [t for t in tests if t["p"] is not None]
check("observatory Holm", zip([t["pHolm"] for t in run], multipletests([t["p"] for t in run], method="holm")[1]), 1e-3, 1e-5)
check("observatory BH", zip([t["pBH"] for t in run], multipletests([t["p"] for t in run], method="fdr_bh")[1]), 1e-3, 1e-5)
# White-ball p-values are simulated. For n draws of k distinct balls from N, the ball
# counts have the multinomial covariance shrunk by (N-k)/(N-1), so X2*(N-1)/(N-k) is
# asymptotically chi-square(N-1): an analytic check on the simulation.
for t in run:
    if t["family"] != "white-balls": continue
    N = int(t["scope"].split("–")[-1])
    p2 = stats.chi2.sf(t["statistic"] * (N - 1) / (N - 5), N - 1)
    se = math.sqrt(max(p2 * (1 - p2), 0.003) / obs["monteCarloReps"])
    check(f"observatory {t['id']} (simulated p {t['p']:.3f}, analytic {p2:.3f})", [(abs(p2 - t["p"]) <= 4 * se, True)])

for n, c, b, w in res: print(f"{'FAIL' if b else 'ok  '} {n}: {c} values, {b} mismatches, worst relative difference {w:.1e}")
print(f"\n{len(res)} checks, {sum(r[1] for r in res):,} values compared, {sum(r[2] for r in res)} mismatches")
sys.exit(any(r[2] for r in res))
