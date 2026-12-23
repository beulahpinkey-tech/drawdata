/**
 * Binomial inference helpers for "observed hit rate vs chance baseline"
 * comparisons (Formula Lab and anywhere else a count of successes in n
 * independent trials is compared with a theoretical probability p0).
 *
 * Why not a fixed "±0.5 points is noise" rule: the noise band depends on n
 * and p0. For a 1-in-1,000 event over 25,000 trials the standard error is
 * √(p0(1−p0)/n) ≈ 0.02 percentage points, so a fixed ±0.5-point band would
 * wave through a deviation 25 standard errors wide; for small n it is too
 * strict. These functions size the band to the data.
 *
 * Model assumptions (stated wherever results are shown):
 *   • trials are independent, each with the same success probability p0;
 *   • when a rule's candidate-set size varies per trial, p0 is the MEAN
 *     per-trial chance — the true null is Poisson-binomial, whose variance is
 *     ≤ the binomial's, so these intervals are slightly conservative.
 */

/** ln Γ(x) via Lanczos (g=7, n=9). Accurate to ~1e-13 for x > 0. */
export function lnGamma(x: number): number {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** ln P(X = k) for X ~ Binomial(n, p). */
export function binomLogPmf(k: number, n: number, p: number): number {
  if (k < 0 || k > n) return -Infinity;
  if (p <= 0) return k === 0 ? 0 : -Infinity;
  if (p >= 1) return k === n ? 0 : -Infinity;
  return lnGamma(n + 1) - lnGamma(k + 1) - lnGamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p);
}

/**
 * Exact two-sided binomial test p-value (the "sum of all outcomes no more
 * likely than the observed one" definition used by R's binom.test).
 * O(n) — fine for the ≤ ~100k trials this site deals with.
 */
export function binomTestTwoSided(k: number, n: number, p0: number): number {
  if (n <= 0) return 1;
  const lpObs = binomLogPmf(k, n, p0);
  const tol = 1e-7; // relative tolerance, as in R
  let sum = 0;
  for (let i = 0; i <= n; i++) {
    const lp = binomLogPmf(i, n, p0);
    if (lp <= lpObs + Math.log1p(tol)) sum += Math.exp(lp);
  }
  return Math.min(1, sum);
}

/** Wilson score interval for a proportion (default 95%). Good coverage even when k is 0 or small. */
export function wilsonInterval(k: number, n: number, z = 1.959963984540054): { lo: number; hi: number } {
  if (n <= 0) return { lo: 0, hi: 1 };
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

/** Standard error of a proportion under the null p0. */
export const nullStdError = (n: number, p0: number) => (n > 0 ? Math.sqrt((p0 * (1 - p0)) / n) : NaN);

export type RateComparison = {
  k: number;
  n: number;
  observed: number;
  expected: number;
  ci95: { lo: number; hi: number };
  /** (observed − expected) / SE under the null. */
  z: number;
  pValue: number;
  /** Ratio observed / expected — an effect size that reads the same at any scale. */
  ratio: number;
};

export function compareRate(k: number, n: number, p0: number): RateComparison {
  const observed = n > 0 ? k / n : 0;
  const se = nullStdError(n, p0);
  return {
    k,
    n,
    observed,
    expected: p0,
    ci95: wilsonInterval(k, n),
    z: se > 0 ? (observed - p0) / se : 0,
    pValue: binomTestTwoSided(k, n, p0),
    ratio: p0 > 0 ? observed / p0 : NaN,
  };
}
