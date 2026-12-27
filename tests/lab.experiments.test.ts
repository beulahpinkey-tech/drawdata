/** The teaching experiments: reproducible, and right on average over many seeds. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_SEED, clustering, falseDiscoveries, gamblersFallacy, optionalStopping, overfitting, randomVariation, runAll, selectionBias } from "../lib/lab/experiments";

const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got - want) <= tol, `${what}: got ${got}, want ${want} ± ${tol}`);

test("same seed, same results; different seed, different results", () => {
  assert.deepEqual(runAll(DEFAULT_SEED), runAll(DEFAULT_SEED));
  assert.notDeepEqual(runAll(1), runAll(2));
});

test("random variation shrinks as the sample grows", () => {
  for (const s of SEEDS.slice(0, 10)) {
    const r = randomVariation(s);
    const spread = r.map((x) => x.highest - x.lowest);
    assert.ok(spread[0] > spread[2] && spread[1] > spread[3]);
  }
});

test("overfitting: the best of 1,000 rules looks good in training and is ordinary on new draws", () => {
  const r = SEEDS.map((s) => overfitting(s));
  assert.ok(mean(r.map((x) => x.trainHits)) > 7); // expected 2 for any rule fixed in advance
  near(mean(r.map((x) => x.testHits)), 2, 0.9, "mean hits on new draws"); // 4 SE of Poisson(2)/40
});

test("selection bias: storytellers beat the average only in the period they were chosen on", () => {
  const r = SEEDS.map((s) => selectionBias(s));
  near(mean(r.map((x) => x.everyone)), 1, 0.05, "everyone");
  assert.ok(r.every((x) => x.told >= 3));
  near(mean(r.map((x) => x.toldNext)), 1, 0.1, "storytellers, next period");
});

test("clustering: back-to-back repeats happen about 1 time in 10", () => {
  near(mean(SEEDS.map((s) => clustering(s).repeats)), 99.9, 6, "repeats");
});

test("gambler's fallacy: a long absence does not change the next draw", () => {
  const r = SEEDS.slice(0, 12).map((s) => gamblersFallacy(s, 50_000));
  for (const k of [0, 1, 2, 3]) near(mean(r.map((x) => x[k].rate)), 0.1, 0.004, `absent ≥ ${r[0][k].absent}`);
});

test("false discoveries: about 5% raw, almost none after correction", () => {
  const r = SEEDS.map((s) => falseDiscoveries(s));
  near(mean(r.map((x) => x.raw)), 10, 2, "raw");
  assert.ok(mean(r.map((x) => x.holm)) < 0.25);
  assert.ok(r.every((x) => x.bh >= x.holm && x.raw >= x.bh));
});

test("optional stopping inflates false positives well above 5%", () => {
  const r = SEEDS.slice(0, 10).map((s) => optionalStopping(s));
  near(mean(r.map((x) => x.atEnd)), 0.05, 0.01, "one look at the end");
  assert.ok(mean(r.map((x) => x.ever)) > 0.15);
});
