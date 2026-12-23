/**
 * Chi-square machinery for the randomness observatory: the central and
 * noncentral chi-square distributions, a seeded random generator for Monte
 * Carlo tests, and multiple-testing corrections.
 *
 * Everything here is plain arithmetic with no dependencies so it runs the
 * same at build time and in tests. Accuracy is checked in
 * tests/stats.chisq.test.ts against closed forms (even degrees of freedom)
 * and published critical values.
 */
import { lnGamma } from "./binomial";

/**
 * Regularized upper incomplete gamma Q(a, x) = Γ(a, x) / Γ(a).
 * Series for x < a + 1, Lentz continued fraction otherwise (Numerical
 * Recipes §6.2). Relative accuracy ~1e-12 over the range used here.
 */
export function gammaQ(a: number, x: number): number {
  if (!(a > 0) || x < 0 || !Number.isFinite(x)) {
    if (x === Infinity) return 0;
    throw new RangeError(`gammaQ(${a}, ${x})`);
  }
  if (x === 0) return 1;
  const lnPre = -x + a * Math.log(x) - lnGamma(a);
  if (x < a + 1) {
    // P(a, x) by series, Q = 1 − P
    let sum = 1 / a;
    let term = sum;
    for (let n = 1; n < 10_000; n++) {
      term *= x / (a + n);
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * 1e-15) break;
    }
    return Math.max(0, 1 - sum * Math.exp(lnPre));
  }
  const tiny = 1e-300;
  let b = x + 1 - a;
  let c = 1 / tiny;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 10_000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c;
    if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < 1e-15) break;
  }
  return Math.min(1, Math.exp(lnPre) * h);
}

/** P(X ≥ x) for X ~ χ²(df). */
export function chiSquareSf(x: number, df: number): number {
  if (x <= 0) return 1;
  return gammaQ(df / 2, x / 2);
}

/** Critical value c with P(χ²(df) ≥ c) = alpha, by bisection. */
export function chiSquareCritical(alpha: number, df: number): number {
  let lo = 0;
  let hi = Math.max(10, df * 10);
  while (chiSquareSf(hi, df) > alpha) hi *= 2;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (chiSquareSf(mid, df) > alpha) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * P(X ≥ x) for X ~ noncentral χ²(df, λ): a Poisson(λ/2) mixture of central
 * χ²(df + 2j) tails, summed outward from the Poisson mode until the
 * remaining Poisson mass is negligible.
 */
export function noncentralChiSquareSf(x: number, df: number, lambda: number): number {
  if (lambda <= 0) return chiSquareSf(x, df);
  const mu = lambda / 2;
  const mode = Math.floor(mu);
  const logPois = (j: number) => -mu + j * Math.log(mu) - lnGamma(j + 1);
  let total = 0;
  let mass = 0;
  for (let j = mode; j < mode + 100_000; j++) {
    const w = Math.exp(logPois(j));
    total += w * chiSquareSf(x, df + 2 * j);
    mass += w;
    if (w < 1e-16 && j > mode + 10) break;
  }
  for (let j = mode - 1; j >= 0; j--) {
    const w = Math.exp(logPois(j));
    total += w * chiSquareSf(x, df + 2 * j);
    mass += w;
    if (w < 1e-16) break;
  }
  return Math.min(1, total / mass);
}

/**
 * Power analysis for a chi-square test on n observations: the smallest
 * Cohen's effect size w that this test detects with probability `power` at
 * level `alpha`. Noncentrality λ = n·w², so w = √(λ/n), with λ found by
 * bisection on the noncentral tail.
 */
export function minimumDetectableW(n: number, df: number, alpha = 0.05, power = 0.8): number {
  if (n <= 0) return Infinity;
  const crit = chiSquareCritical(alpha, df);
  let lo = 0;
  let hi = 1;
  while (noncentralChiSquareSf(crit, df, hi) < power) hi *= 2;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (noncentralChiSquareSf(crit, df, mid) < power) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(hi / n);
}

/** Pearson X² for observed counts against expected counts. */
export function pearsonStatistic(observed: number[], expected: number[]): number {
  let x2 = 0;
  for (let i = 0; i < observed.length; i++) {
    if (expected[i] > 0) x2 += (observed[i] - expected[i]) ** 2 / expected[i];
  }
  return x2;
}

/** Seeded PRNG (mulberry32): same seed, same sequence, on every machine. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Holm step-down adjusted p-values (controls the family-wise error rate). */
export function holmAdjust(p: number[]): number[] {
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const m = p.length;
  const out = new Array<number>(m);
  let running = 0;
  order.forEach(([v, i], rank) => {
    running = Math.max(running, Math.min(1, (m - rank) * v));
    out[i] = running;
  });
  return out;
}

/** Benjamini–Hochberg adjusted p-values (controls the false discovery rate). */
export function bhAdjust(p: number[]): number[] {
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const m = p.length;
  const out = new Array<number>(m);
  let running = 1;
  for (let rank = m - 1; rank >= 0; rank--) {
    const [v, i] = order[rank];
    running = Math.min(running, Math.min(1, (v * m) / (rank + 1)));
    out[i] = running;
  }
  return out;
}
