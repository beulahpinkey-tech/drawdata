/**
 * Randomness tests used by the observatory (scripts/randomness.ts →
 * lib/data/randomness.json → /randomness). Each returns the statistic, its
 * null distribution, a p-value, an effect size and the smallest effect the
 * sample could reliably detect, so a non-significant result is never read as
 * "proven random".
 *
 * Methods (definitions and assumptions are also shown on the page):
 *
 * uniformityTest — Pearson chi-square goodness of fit of category counts to
 *   equal probabilities. H0: every category has probability 1/k. df = k−1.
 *   Valid when every expected count ≥ 5 (Cochran); otherwise not run.
 *
 * independenceTest — Pearson chi-square test of independence on an r×c
 *   table (e.g. this draw's digit × next draw's digit). H0: the row and
 *   column variables are independent. df = (r−1)(c−1) over non-empty rows
 *   and columns. Same expected-count rule, using fitted expected counts.
 *
 * ballFrequencyMonteCarlo — for "k distinct balls from a pool of N" games.
 *   Pearson X² of each ball's count against n·k/N, but the counts are
 *   negatively correlated (no ball repeats within a draw), so X² is not
 *   χ²(N−1). The null distribution is simulated instead: `reps` histories of
 *   n uniformly random k-subsets, seeded, p = (1 + #{X²_sim ≥ X²_obs})/(reps + 1).
 *
 * Effect size is Cohen's w, estimated without its upward bias: the raw
 * √(X²/n) averages about √(df/n) even when there is no effect at all, so we
 * report ŵ = √(max(0, X² − E₀[X²]) / n), where E₀[X²] is the statistic's null
 * mean (df for χ² tests; N − k for the ball test). For an r×c table,
 * Cramér's V = ŵ/√(min(r,c)−1) is also given. minimumDetectableW is the w the test finds
 * with 80% power at α = 0.05 for this n — the honest limit on what "no
 * significant deviation" can mean.
 */
import { chiSquareSf, minimumDetectableW, mulberry32, pearsonStatistic } from "./chisq";

export const MIN_EXPECTED = 5;

/** Bias-corrected Cohen's w from a statistic whose null mean is `nullMean`. */
export const effectW = (x2: number, nullMean: number, n: number) => Math.sqrt(Math.max(0, x2 - nullMean) / n);

export type TestResult = {
  n: number;
  statistic: number | null;
  df: number;
  p: number | null;
  pMethod: "asymptotic" | "monte-carlo";
  /** Bias-corrected Cohen's w (0 when X² is at or below its null mean); null when not run. */
  w: number | null;
  cramerV?: number | null;
  /** Smallest w detectable with 80% power at α = 0.05. */
  mdeW: number | null;
  minExpected: number;
  status: "ok" | "insufficient";
  reps?: number;
  seed?: number;
};

export function uniformityTest(counts: number[]): TestResult {
  const n = counts.reduce((a, b) => a + b, 0);
  const k = counts.length;
  const e = n / k;
  const df = k - 1;
  if (n === 0 || e < MIN_EXPECTED) {
    return { n, statistic: null, df, p: null, pMethod: "asymptotic", w: null, mdeW: null, minExpected: e, status: "insufficient" };
  }
  const x2 = pearsonStatistic(counts, new Array(k).fill(e));
  return {
    n,
    statistic: x2,
    df,
    p: chiSquareSf(x2, df),
    pMethod: "asymptotic",
    w: effectW(x2, df, n),
    mdeW: minimumDetectableW(n, df),
    minExpected: e,
    status: "ok",
  };
}

export function independenceTest(table: number[][]): TestResult {
  const rowsAll = table.map((r) => r.reduce((a, b) => a + b, 0));
  const colsAll = table[0].map((_, j) => table.reduce((a, r) => a + r[j], 0));
  const rows = rowsAll.map((v, i) => [v, i] as const).filter(([v]) => v > 0);
  const cols = colsAll.map((v, j) => [v, j] as const).filter(([v]) => v > 0);
  const n = rowsAll.reduce((a, b) => a + b, 0);
  const df = Math.max(0, (rows.length - 1) * (cols.length - 1));
  let minE = Infinity;
  let x2 = 0;
  for (const [ri, i] of rows) {
    for (const [cj, j] of cols) {
      const e = (ri * cj) / n;
      minE = Math.min(minE, e);
      x2 += (table[i][j] - e) ** 2 / e;
    }
  }
  if (n === 0 || df === 0 || minE < MIN_EXPECTED) {
    return { n, statistic: null, df, p: null, pMethod: "asymptotic", w: null, cramerV: null, mdeW: null, minExpected: n ? minE : 0, status: "insufficient" };
  }
  const w = effectW(x2, df, n);
  return {
    n,
    statistic: x2,
    df,
    p: chiSquareSf(x2, df),
    pMethod: "asymptotic",
    w,
    cramerV: w / Math.sqrt(Math.min(rows.length, cols.length) - 1),
    mdeW: minimumDetectableW(n, df),
    minExpected: minE,
    status: "ok",
  };
}

/** Counts of each ball 1..pool across draws of k distinct balls. */
export function ballCounts(draws: number[][], pool: number): number[] {
  const counts = new Array(pool).fill(0);
  for (const d of draws) for (const b of d) counts[b - 1]++;
  return counts;
}

export function ballFrequencyMonteCarlo(draws: number[][], pool: number, k: number, reps: number, seed: number): TestResult {
  const nDraws = draws.length;
  const e = (nDraws * k) / pool;
  const df = pool - 1;
  if (nDraws === 0 || e < MIN_EXPECTED) {
    return { n: nDraws, statistic: null, df, p: null, pMethod: "monte-carlo", w: null, mdeW: null, minExpected: e, status: "insufficient", reps, seed };
  }
  const expected = new Array(pool).fill(e);
  const observed = pearsonStatistic(ballCounts(draws, pool), expected);
  const rand = mulberry32(seed);
  const counts = new Array<number>(pool);
  const picked = new Uint8Array(pool);
  let atLeast = 0;
  for (let r = 0; r < reps; r++) {
    counts.fill(0);
    for (let d = 0; d < nDraws; d++) {
      picked.fill(0);
      for (let got = 0; got < k; ) {
        const b = Math.floor(rand() * pool);
        if (picked[b]) continue;
        picked[b] = 1;
        counts[b]++;
        got++;
      }
    }
    if (pearsonStatistic(counts, expected) >= observed) atLeast++;
  }
  const balls = nDraws * k;
  return {
    n: nDraws,
    statistic: observed,
    df,
    p: (1 + atLeast) / (reps + 1),
    pMethod: "monte-carlo",
    w: effectW(observed, pool - k, balls),
    // Approximation: treats the n·k balls as independent χ²(N−1) observations.
    mdeW: minimumDetectableW(balls, df),
    minExpected: e,
    status: "ok",
    reps,
    seed,
  };
}

/** Stable 32-bit seed for a test id, so results don't depend on run order. */
export function seedFor(id: string, base: number): number {
  let h = 0x811c9dc5 ^ base;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
