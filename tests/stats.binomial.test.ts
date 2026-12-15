// Reference values are closed-form binomial coefficients and tail sums worked
// by hand (shown inline), plus published Wilson-interval values for
// k=0/n=10 and k=5/n=10. None is produced by the code under test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { binomLogPmf, binomTestTwoSided, wilsonInterval, compareRate } from "../lib/stats/binomial";

const close = (a: number, b: number, tol: number, msg?: string) =>
  assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} expected ${b}, got ${a}`);

test("pmf matches closed form on small cases", () => {
  // C(10,3)·0.5^10 = 120/1024
  close(Math.exp(binomLogPmf(3, 10, 0.5)), 120 / 1024, 1e-12);
  // C(5,0)·0.9^5
  close(Math.exp(binomLogPmf(0, 5, 0.1)), 0.59049, 1e-12);
  // P(X=1), X~Bin(1000, 1/1000) = 0.999^999
  close(Math.exp(binomLogPmf(1, 1000, 0.001)), Math.pow(0.999, 999), 1e-10);
  assert.equal(binomLogPmf(-1, 10, 0.5), -Infinity);
  assert.equal(binomLogPmf(11, 10, 0.5), -Infinity);
});

test("pmf sums to 1 (property, several n/p)", () => {
  for (const [n, p] of [[1, 0.3], [17, 0.5], [250, 0.01], [3000, 0.001]] as const) {
    let s = 0;
    for (let k = 0; k <= n; k++) s += Math.exp(binomLogPmf(k, n, p));
    close(s, 1, 1e-9, `n=${n} p=${p}`);
  }
});

test("exact two-sided test agrees with symmetric closed form", () => {
  // Bin(10, .5), k=2: P(X<=2)+P(X>=8) = 2·(1+10+45)/1024 = 112/1024
  close(binomTestTwoSided(2, 10, 0.5), 112 / 1024, 1e-12);
  // k = n/2 → p-value 1
  close(binomTestTwoSided(5, 10, 0.5), 1, 1e-12);
  // Bin(20,.5), k=15: 2·P(X>=15) = 2·(15504+4845+1140+190+20+1)/2^20
  close(binomTestTwoSided(15, 20, 0.5), (2 * 21700) / 1048576, 1e-12);
});

test("exact test: asymmetric case vs hand-summed tail", () => {
  // Bin(1000, 0.001), observed k=5. Outcomes with pmf <= pmf(5) are k>=5 only
  // (pmf(0) ≈ .3677 > pmf(5)), so p = P(X>=5) = 1 − Σ_{k=0..4} pmf(k).
  let head = 0;
  for (let k = 0; k <= 4; k++) head += Math.exp(binomLogPmf(k, 1000, 0.001));
  close(binomTestTwoSided(5, 1000, 0.001), 1 - head, 1e-10);
  assert.ok(binomTestTwoSided(5, 1000, 0.001) < 0.01);
});

test("Wilson interval: textbook values", () => {
  // k=0,n=10 → [0, 0.2775] (95%)
  const a = wilsonInterval(0, 10);
  close(a.lo, 0, 1e-12);
  close(a.hi, 0.27753, 1e-4);
  // k=5,n=10 → [0.2366, 0.7634]
  const b = wilsonInterval(5, 10);
  close(b.lo, 0.23659, 1e-4);
  close(b.hi, 0.76341, 1e-4);
});

test("Wilson interval always contains the point estimate (property)", () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let i = 0; i < 500; i++) {
    const n = 1 + Math.floor(rnd() * 5000);
    const k = Math.floor(rnd() * (n + 1));
    const { lo, hi } = wilsonInterval(k, n);
    assert.ok(lo <= k / n + 1e-12 && k / n - 1e-12 <= hi && lo >= 0 && hi <= 1, `k=${k} n=${n}`);
  }
});

test("the ±0.5-point rule it replaces was badly miscalibrated", () => {
  // Pick 3 straight: p0 = 1/1000 over 25,000 transitions. A rate of 0.30%
  // (75 hits vs 25 expected) is only +0.2 points — inside the old ±0.5 band —
  // yet it is ~10 standard errors from chance.
  const r = compareRate(75, 25_000, 0.001);
  assert.ok(Math.abs(r.observed - r.expected) * 100 < 0.5);
  assert.ok(r.z > 9);
  assert.ok(r.pValue < 1e-12);
  // And a result exactly at chance is not "significant".
  assert.ok(compareRate(25, 25_000, 0.001).pValue > 0.9);
});
