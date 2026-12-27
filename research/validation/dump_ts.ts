/**
 * Dumps the site's own outputs for fixed inputs so crosscheck.py can
 * recompute them with SciPy/statsmodels/pandas. Usage:
 *   npx tsx research/validation/dump_ts.ts > .cache/ts_dump.json
 */
import { readFileSync } from "node:fs";
import { checkDigits, checkPowerball } from "../../lib/analytics/check";
import * as digits from "../../lib/analytics/digits";
import { backtestRule, type Rule } from "../../lib/analytics/formula";
import { decodeDrawFile } from "../../lib/draw-codec";
import * as binom from "../../lib/stats/binomial";
import * as chisq from "../../lib/stats/chisq";
import type { Game } from "../../lib/types";

const load = (g: string) => decodeDrawFile(JSON.parse(readFileSync(`lib/data/${g}.json`, "utf8")));
const grid = <A, B, C>(as: A[], bs: B[], cs: C[]) => as.flatMap((a) => bs.flatMap((b) => cs.map((c) => [a, b, c] as [A, B, C])));

const RULES: Omit<Rule, "game">[] = [
  { target: "straight", steps: [{ op: "shift", k: 3, sources: [0, 2] }] },
  { target: "straight", steps: [{ op: "mirror", sources: [1] }] },
  { target: "straight", steps: [{ op: "reverse", sources: [0, 1, 2] }] },
  { target: "straight", steps: [{ op: "swap", sources: [0, 1] }] },
  { target: "straight", steps: [{ op: "multiply_pair_2digit", sources: [0, 1], targets: [1, 2] }] },
  { target: "straight", steps: [{ op: "anchor", sources: [0] }] },
  { target: "straight", steps: [{ op: "shift", k: 1, sources: [0] }, { op: "mirror", sources: [2] }, { op: "swap", sources: [1, 2] }] },
];
const rules = (["ny-pick3", "pa-pick4"] as Game[]).flatMap((game) => {
  const draws = load(game).slice(-4000);
  return RULES.map((r) => ({ game, rule: r, result: backtestRule(draws, { game, ...r }) }));
});

const ps = [0.0004, 0.012, 0.03, 0.03, 0.2, 0.5, 0.0009, 0.74, 0.049, 1];
const nyp = load("ny-pick3");
const pa4 = load("pa-pick4");
const pb = load("powerball");
const d3 = (d: (typeof nyp)[number]) => d.digits;
console.log(
  JSON.stringify({
    lnGamma: [0.5, 1, 3.7, 25, 1e4, 3.6e5].map((x) => [x, binom.lnGamma(x)]),
    binomLogPmf: grid([0, 3, 40], [40, 1000], [0.001, 0.1, 0.5]).map((a) => [a, binom.binomLogPmf(...a)]),
    binomTest: [[0, 500, 0.001], [3, 1000, 0.001], [55, 500, 0.1], [260, 500, 0.5], [31, 26000, 0.001], [2700, 26000, 0.1]].map((a) => [a, binom.binomTestTwoSided(a[0], a[1], a[2])]),
    wilson: [[0, 50], [3, 1000], [55, 500], [26000, 26000]].map((a) => [a, binom.wilsonInterval(a[0], a[1])]),
    compareRate: [[55, 500, 0.1], [3, 1000, 0.001]].map((a) => [a, binom.compareRate(a[0], a[1], a[2])]),
    gammaQ: grid([0.5, 4.5, 40.5], [0.1, 5, 60], [0]).map(([a, x]) => [[a, x], chisq.gammaQ(a, x)]),
    chi2sf: grid([1, 16.9, 103, 250], [9, 81, 68], [0]).map(([x, df]) => [[x, df], chisq.chiSquareSf(x, df)]),
    chi2crit: grid([0.05, 0.001], [9, 81], [0]).map(([a, df]) => [[a, df], chisq.chiSquareCritical(a, df)]),
    ncx2sf: grid([16.9, 103], [9, 81], [1, 15, 60]).map((a) => [a, chisq.noncentralChiSquareSf(...a)]),
    mdeW: grid([500, 17000], [9, 81], [0]).map(([n, df]) => [[n, df], chisq.minimumDetectableW(n, df)]),
    pearson: [chisq.pearsonStatistic([12, 8, 10, 14, 6], [10, 10, 10, 10, 10])],
    ps, holm: chisq.holmAdjust(ps), bh: chisq.bhAdjust(ps),
    rng: ((r) => Array.from({ length: 5 }, r))(chisq.mulberry32(42)),
    digits: [["ny-pick3", nyp], ["pa-pick4", pa4]].map(([g, d]) => {
      const draws = d as typeof nyp;
      const probe = d3(draws[1234])!;
      return {
        game: g, probe,
        pairs: digits.pairFrequency(draws).matrix,
        rolling: digits.rollingDigitFrequency(draws, 300).counts,
        carry: digits.carryoverAnalysis(draws),
        mirror: digits.mirrorCarryover(draws),
        lookup: ((l) => ({ straight: l.straightCount, box: l.boxCount, lastS: l.lastSeenStraight, lastB: l.lastSeenBox, sum: l.sum, root: l.root }))(digits.numberLookup(draws, probe)),
        check: ((c) => ({ per: c.perDigitCounts, straight: c.exactStraightOccurrences.length, box: c.exactBoxOccurrences, pct: c.sumPercentile }))(checkDigits(draws, probe, probe.length)),
      };
    }),
    digitalRoot: Array.from({ length: 37 }, (_, n) => digits.digitalRoot(n)),
    checkPb: ((c) => ({ probe: [pb[1500].whites, pb[1500].special], per: c.perWhiteCounts, red: c.redCount, five: c.fiveWhiteMatches, jackpot: c.exactJackpotMatches.length, pct: c.sumPercentile }))(checkPowerball(pb, pb[1500].whites!, pb[1500].special!)),
    rules,
  }),
);
