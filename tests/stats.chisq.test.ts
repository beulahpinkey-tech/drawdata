/**
 * Chi-square machinery and randomness tests, checked against independent
 * references: closed forms (even df, df = 1 via the normal), published
 * critical values, hand-worked adjustments, and synthetic data with known
 * properties generated from a fixed seed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bhAdjust,
  chiSquareCritical,
  chiSquareSf,
  holmAdjust,
  minimumDetectableW,
  mulberry32,
  noncentralChiSquareSf,
} from "../lib/stats/chisq";
import { ballFrequencyMonteCarlo, independenceTest, uniformityTest } from "../lib/stats/randomness";

const close = (a: number, b: number, tol: number, msg = "") =>
  assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} vs ${b} (tol ${tol})`);

/** Closed form for even df: P(χ²(2k) ≥ x) = e^{−x/2} Σ_{i<k} (x/2)^i / i!. */
function evenDfSf(x: number, df: number): number {
  const h = x / 2;
  let term = 1;
  let sum = 1;
  for (let i = 1; i < df / 2; i++) {
    term *= h / i;
    sum += term;
  }
  return Math.exp(-h) * sum;
}

test("chi-square tail matches the even-df closed form across a grid (property)", () => {
  for (const df of [2, 4, 8, 18, 80, 100]) {
    for (const x of [0.1, 1, 3, df / 2, df, df + 5, 2 * df, 3 * df + 10]) {
      const ref = evenDfSf(x, df);
      close(chiSquareSf(x, df), ref, Math.max(1e-12, ref * 1e-9), `df=${df} x=${x}`);
    }
  }
});

test("published critical values", () => {
  close(chiSquareCritical(0.05, 1), 3.841458820694124, 1e-8);
  close(chiSquareCritical(0.01, 1), 6.634896601021214, 1e-8);
  close(chiSquareCritical(0.05, 2), 5.991464547107979, 1e-8);
  close(chiSquareCritical(0.05, 9), 16.918977604620448, 1e-8);
  close(chiSquareCritical(0.01, 9), 21.665994333461924, 1e-8);
  close(chiSquareCritical(0.05, 10), 18.307038053275146, 1e-8);
});

test("noncentral chi-square: df = 1 equals the two-sided z-test power", () => {
  // P(χ²₁(λ) > 3.8415) = Φ(√λ − 1.96) + Φ(−√λ − 1.96). For √λ = 1.95996 + 0.84162 the
  // first term is 0.8 exactly and the second ≈ 9.7e-7.
  const lambda = (1.959963984540054 + 0.8416212335729143) ** 2;
  close(noncentralChiSquareSf(3.841458820694124, 1, lambda), 0.8000010, 2e-6);
  close(noncentralChiSquareSf(5, 4, 0), chiSquareSf(5, 4), 1e-15);
  close(minimumDetectableW(100, 1), Math.sqrt(7.848879734349 / 100), 1e-5);
});

test("Holm and BH adjustments match hand-worked values", () => {
  const p = [0.01, 0.04, 0.03, 0.005];
  holmAdjust(p).forEach((v, i) => close(v, [0.03, 0.06, 0.06, 0.02][i], 1e-12));
  bhAdjust(p).forEach((v, i) => close(v, [0.02, 0.04, 0.04, 0.02][i], 1e-12));
  assert.deepEqual(holmAdjust([0.9, 0.8]), [1, 1]); // 2 × 0.8 caps at 1; monotone step-down
});

test("mulberry32 is reproducible from its seed", () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 100; i++) assert.equal(a(), b());
  assert.notEqual(mulberry32(1)(), mulberry32(2)());
});

test("uniformity test on fair synthetic digits rejects at about the nominal rate", () => {
  const rand = mulberry32(20261223);
  let rejections = 0;
  const trials = 400;
  for (let t = 0; t < trials; t++) {
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 1000; i++) counts[Math.floor(rand() * 10)]++;
    if (uniformityTest(counts).p! < 0.05) rejections++;
  }
  // Binomial(400, 0.05): mean 20, sd ≈ 4.4. Accept 8..34 (about ±3 sd).
  assert.ok(rejections >= 8 && rejections <= 34, `rejections ${rejections}`);
});

test("uniformity test detects a planted bias the sample is powered for", () => {
  const rand = mulberry32(7);
  const counts = new Array(10).fill(0);
  // digit 0 twice as likely as the rest: w ≈ 0.27, far above the MDE at n = 5,000
  for (let i = 0; i < 5000; i++) {
    const u = rand() * 11;
    counts[u < 2 ? 0 : Math.floor(u) - 1]++;
  }
  const r = uniformityTest(counts);
  assert.ok(r.p! < 1e-6);
  assert.ok(r.w! > r.mdeW!);
});

test("tests refuse to run when expected counts are below 5", () => {
  assert.equal(uniformityTest([1, 2, 3, 0, 1, 2, 3, 1, 2, 0]).status, "insufficient");
  const tiny = Array.from({ length: 10 }, () => new Array(10).fill(1));
  assert.equal(independenceTest(tiny).status, "insufficient");
});

test("independence test: independent synthetic pairs pass, copied pairs fail", () => {
  const rand = mulberry32(99);
  const indep = Array.from({ length: 10 }, () => new Array(10).fill(0));
  const dep = Array.from({ length: 10 }, () => new Array(10).fill(0));
  for (let i = 0; i < 20000; i++) {
    const a = Math.floor(rand() * 10);
    indep[a][Math.floor(rand() * 10)]++;
    dep[a][rand() < 0.2 ? a : Math.floor(rand() * 10)]++;
  }
  const ri = independenceTest(indep);
  assert.equal(ri.df, 81);
  assert.ok(ri.p! > 0.001, `independent p ${ri.p}`);
  assert.ok(independenceTest(dep).p! < 1e-10);
});

test("Monte Carlo ball test: reproducible, calibrated on fair draws, detects a loaded ball", () => {
  const rand = mulberry32(5);
  const draw = (loaded: boolean) => {
    const s = new Set<number>();
    if (loaded && rand() < 0.3) s.add(1);
    while (s.size < 5) s.add(1 + Math.floor(rand() * 40));
    return [...s];
  };
  const fair = Array.from({ length: 800 }, () => draw(false));
  const a = ballFrequencyMonteCarlo(fair, 40, 5, 300, 123);
  const b = ballFrequencyMonteCarlo(fair, 40, 5, 300, 123);
  assert.deepEqual(a, b);
  assert.ok(a.p! > 0.01, `fair p ${a.p}`);
  const loaded = Array.from({ length: 800 }, () => draw(true));
  assert.ok(ballFrequencyMonteCarlo(loaded, 40, 5, 300, 123).p! <= 1 / 301 + 1e-12);
});
