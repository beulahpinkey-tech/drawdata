/**
 * Seeded experiments on simulated fair Pick 3 draws. Because the draws are
 * fair by construction, anything that looks like a pattern here is an artefact
 * of chance or of how the question was asked. Same seed, same numbers.
 *
 * No real draw is used and nothing here says anything about a future draw.
 */
import { binomTestTwoSided, wilsonInterval } from "../stats/binomial";
import { bhAdjust, chiSquareCritical, chiSquareSf, holmAdjust, mulberry32, pearsonStatistic } from "../stats/chisq";

export const DEFAULT_SEED = 20261227;

/** Independent stream per experiment, so changing one never shifts another. */
const rng = (seed: number, experiment: number) => mulberry32((seed ^ Math.imul(experiment, 0x9e3779b1)) >>> 0);

/** n fair three-digit draws, each 0..999 with equal probability. */
export function fairDraws(n: number, rand: () => number): Uint16Array {
  const out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.floor(rand() * 1000);
  return out;
}
const firstDigit = (d: number) => Math.floor(d / 100);

// 1 ── Random variation ─────────────────────────────────────────────
export function randomVariation(seed: number) {
  const draws = fairDraws(100_000, rng(seed, 1));
  const counts = new Array<number>(10).fill(0);
  const sizes = [100, 1_000, 10_000, 100_000];
  const rows: { n: number; lowest: number; highest: number }[] = [];
  let i = 0;
  for (const n of sizes) {
    for (; i < n; i++) counts[firstDigit(draws[i])]++;
    rows.push({ n, lowest: Math.min(...counts) / n, highest: Math.max(...counts) / n });
  }
  return rows;
}

// 2 ── Overfitting ──────────────────────────────────────────────────
/** Try all 1,000 "add k to each digit" rules on past draws, keep the best, then test it on new draws. */
export function overfitting(seed: number, n = 2_000) {
  const draws = fairDraws(2 * n + 1, rng(seed, 2));
  const shiftBetween = (a: number, b: number) =>
    ((firstDigit(b) - firstDigit(a) + 10) % 10) * 100 +
    (((Math.floor(b / 10) % 10) - (Math.floor(a / 10) % 10) + 10) % 10) * 10 +
    (((b % 10) - (a % 10) + 10) % 10);
  const train = new Array<number>(1000).fill(0);
  const test = new Array<number>(1000).fill(0);
  for (let i = 0; i < 2 * n; i++) (i < n ? train : test)[shiftBetween(draws[i], draws[i + 1])]++;
  const best = train.indexOf(Math.max(...train));
  const p = binomTestTwoSided(train[best], n, 1 / 1000);
  return {
    n,
    rulesTried: 1000,
    rule: String(best).padStart(3, "0"),
    expected: n / 1000,
    trainHits: train[best],
    trainP: p,
    /** Bonferroni: the chance that at least one of 1,000 useless rules looks this good is at most this. */
    trainPAdjusted: Math.min(1, p * 1000),
    testHits: test[best],
  };
}

// 3 ── Selection bias ───────────────────────────────────────────────
/** 1,000 people each follow a random number. Only those with 3+ hits tell their story. */
export function selectionBias(seed: number, people = 1_000, n = 1_000, minHits = 3) {
  const rand = rng(seed, 3);
  const count = () => {
    const c = new Uint16Array(1000);
    for (const d of fairDraws(n, rand)) c[d]++;
    return c;
  };
  const picks = fairDraws(people, rand);
  const before = count();
  const after = count();
  const told = Array.from(picks).filter((x) => before[x] >= minHits);
  const mean = (xs: ArrayLike<number>, c: Uint16Array) => (xs.length ? Array.from(xs).reduce((a, x) => a + c[x], 0) / xs.length : 0);
  return { people, n, minHits, storytellers: told.length, everyone: mean(picks, before), told: mean(told, before), toldNext: mean(told, after) };
}

// 4 ── Clustering illusion ──────────────────────────────────────────
export function clustering(seed: number, n = 1_000) {
  const digits = Array.from(fairDraws(n, rng(seed, 4)), firstDigit);
  let repeats = 0;
  let run = 1;
  let longestRun = 1;
  const last = new Array<number>(10).fill(-1);
  let longestAbsence = 0;
  digits.forEach((d, i) => {
    if (i > 0) {
      run = digits[i - 1] === d ? run + 1 : 1;
      if (run > 1) repeats++;
      longestRun = Math.max(longestRun, run);
    }
    longestAbsence = Math.max(longestAbsence, i - last[d] - 1);
    last[d] = i;
  });
  for (const l of last) longestAbsence = Math.max(longestAbsence, n - 1 - l);
  return { n, strip: digits.slice(0, 120), repeats, expectedRepeats: (n - 1) / 10, longestRun, longestAbsence };
}

// 5 ── Gambler's fallacy ────────────────────────────────────────────
/** How often a digit appears next, after it has been absent for at least `absent` draws. */
export function gamblersFallacy(seed: number, n = 100_000) {
  const draws = fairDraws(n, rng(seed, 5));
  const thresholds = [0, 10, 20, 30];
  const hit = thresholds.map(() => 0);
  const tries = thresholds.map(() => 0);
  const last = new Array<number>(10).fill(-1);
  for (let i = 0; i < n; i++) {
    const d = firstDigit(draws[i]);
    for (let v = 0; v < 10; v++) {
      const absent = i - last[v] - 1;
      thresholds.forEach((t, k) => {
        if (absent >= t) {
          tries[k]++;
          if (v === d) hit[k]++;
        }
      });
    }
    last[d] = i;
  }
  return thresholds.map((absent, k) => ({ absent, tries: tries[k], rate: hit[k] / tries[k], ci: wilsonInterval(hit[k], tries[k]) }));
}

// 6 ── False discoveries ────────────────────────────────────────────
/** Run the same uniformity test on `tests` separate fair histories. */
export function falseDiscoveries(seed: number, tests = 200, n = 1_000) {
  const rand = rng(seed, 6);
  const ps: number[] = [];
  const expected = new Array<number>(10).fill(n / 10);
  for (let t = 0; t < tests; t++) {
    const c = new Array<number>(10).fill(0);
    for (const d of fairDraws(n, rand)) c[firstDigit(d)]++;
    ps.push(chiSquareSf(pearsonStatistic(c, expected), 9));
  }
  const histogram = new Array<number>(10).fill(0);
  for (const p of ps) histogram[Math.min(9, Math.floor(p * 10))]++;
  const below = (xs: number[]) => xs.filter((p) => p < 0.05).length;
  return { tests, n, expected: tests * 0.05, raw: below(ps), holm: below(holmAdjust(ps)), bh: below(bhAdjust(ps)), smallest: Math.min(...ps), histogram };
}

// 7 ── Stopping when it looks good ──────────────────────────────────
/** Check the same growing history every `every` draws and stop at the first p < 0.05. */
export function optionalStopping(seed: number, studies = 1_000, looks = 20, every = 100) {
  const rand = rng(seed, 7);
  const critical = chiSquareCritical(0.05, 9);
  let ever = 0;
  let atEnd = 0;
  for (let s = 0; s < studies; s++) {
    const c = new Array<number>(10).fill(0);
    let crossed = false;
    let x2 = 0;
    for (let l = 1; l <= looks; l++) {
      for (let i = 0; i < every; i++) c[Math.floor(rand() * 10)]++;
      const e = (l * every) / 10;
      x2 = c.reduce((a, o) => a + (o - e) ** 2 / e, 0);
      if (x2 > critical) crossed = true;
    }
    if (crossed) ever++;
    if (x2 > critical) atEnd++;
  }
  return { studies, looks, every, ever: ever / studies, atEnd: atEnd / studies };
}

export function runAll(seed: number) {
  return {
    seed,
    variation: randomVariation(seed),
    overfit: overfitting(seed),
    selection: selectionBias(seed),
    clusters: clustering(seed),
    gambler: gamblersFallacy(seed),
    discoveries: falseDiscoveries(seed),
    stopping: optionalStopping(seed),
  };
}
export type Results = ReturnType<typeof runAll>;
