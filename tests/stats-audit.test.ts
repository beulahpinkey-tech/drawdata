/**
 * Independent statistical audit of DrawData's calculations.
 *
 * Every expected value in this file is computed WITHOUT calling the code
 * under test: closed-form combinatorics (BigInt), brute-force enumeration
 * written here from scratch, or tiny datasets checked by hand (the hand
 * working is in the comments). Tests that expose a real defect are kept
 * and marked `{ todo: "BUG: ..." }` so the suite stays green while the
 * failure stays visible in the TAP output. See docs/audit/STATISTICAL_AUDIT.md.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  digitFrequencyAcrossPositions,
  digitFrequencyByPosition,
  redFrequency,
  shapeCounts,
  sumDistribution,
  whiteFrequency,
} from "@/lib/analytics/frequency";
import { currentGapsPerValue, gapDistribution } from "@/lib/analytics/gaps";
import { cumulativeUniqueCoverage, perYearCoverage } from "@/lib/analytics/coverage";
import { checkDigits, checkPowerball } from "@/lib/analytics/check";
import {
  boxTypeBreakdown,
  carryoverAnalysis,
  digitalRoot,
  mirrorCarryover,
  numberLookup,
  pairFrequency,
} from "@/lib/analytics/digits";
import { backtestRule, generateCandidates, type Rule } from "@/lib/analytics/formula";
import { COMBO_UNIVERSE, comboDigits, comboFromDigits, comboLabel, parseCombo } from "@/lib/combos/universe";
import { buildComboIndex } from "@/lib/combos/index-build";
import { CURRENT_PB_ERA, POWERBALL_ERAS, eraFor } from "@/lib/ingest/eras";
import { CURRENT_MM_ERA, MEGAMILLIONS_ERAS, mmEraFor } from "@/lib/ingest/megamillions-eras";
import { parsePick, parsePowerball } from "@/lib/ingest/parsers";
import type { Draw, Game } from "@/lib/types";

// ────────────────────────────────────────────────────────────────
// Independent helpers (no code under test)
// ────────────────────────────────────────────────────────────────

/** Exact binomial coefficient in BigInt. */
function C(n: number, k: number): bigint {
  let r = 1n;
  for (let i = 0; i < k; i++) r = (r * BigInt(n - i)) / BigInt(i + 1);
  return r;
}

/** Deterministic PRNG (mulberry32) so property tests are reproducible. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickDraw = (date: string, digits: number[], stream: Draw["stream"] = "evening"): Draw =>
  ({ game: digits.length === 3 ? "pick3" : "pick4", date, stream, digits, index: 0 }) as Draw;

const ballDraw = (date: string, whites: number[], special: number): Draw =>
  ({ game: "powerball", date, whites: whites.slice().sort((a, b) => a - b), special, index: 0 }) as Draw;

/** All 10^P ordered outcomes as digit arrays, most-significant first. */
function allOutcomes(P: number): number[][] {
  const out: number[][] = [];
  for (let x = 0; x < 10 ** P; x++) {
    const d: number[] = [];
    let v = x;
    for (let i = 0; i < P; i++) {
      d.unshift(v % 10);
      v = Math.floor(v / 10);
    }
    out.push(d);
  }
  return out;
}

const digitMask = (ds: number[]) => ds.reduce((m, d) => m | (1 << d), 0);
const popcount = (m: number) => {
  let c = 0;
  while (m) {
    c += m & 1;
    m >>= 1;
  }
  return c;
};
/** Rotate a 10-bit digit mask by +5 (the "mirror" map d → d+5 mod 10). */
const mirrorMask = (m: number) => ((m << 5) | (m >> 5)) & 0x3ff;

const close = (a: number, b: number, eps = 1e-9) =>
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b} (±${eps}), diff ${Math.abs(a - b)}`);

// ────────────────────────────────────────────────────────────────
// 1. Outcome-space sizes and rule eras
// ────────────────────────────────────────────────────────────────

test("outcome spaces: closed-form sizes", () => {
  assert.equal(10n ** 3n, 1000n);
  assert.equal(10n ** 4n, 10000n);
  assert.equal(COMBO_UNIVERSE, 10_000);
  // Powerball 5/69 + 1/26
  assert.equal(C(69, 5) * 26n, 292_201_338n);
  // Mega Millions 2017-10-31 → 2025-04-08 (5/70 + 1/25)
  assert.equal(C(70, 5) * 25n, 302_575_350n);
  // Mega Millions current (5/70 + 1/24, from 2025-04-08)
  assert.equal(C(70, 5) * 24n, 290_472_336n);
});

test("eras: current matrices are 5/69+1/26 (PB) and 5/70+1/24 (MM)", () => {
  assert.deepEqual([CURRENT_PB_ERA.whitePool, CURRENT_PB_ERA.redPool, CURRENT_PB_ERA.start], [69, 26, "2015-10-07"]);
  assert.deepEqual([CURRENT_MM_ERA.whitePool, CURRENT_MM_ERA.redPool, CURRENT_MM_ERA.start], [70, 24, "2025-04-08"]);
  const mm2017 = MEGAMILLIONS_ERAS.find((e) => e.start === "2017-10-31");
  assert.ok(mm2017);
  assert.deepEqual([mm2017.whitePool, mm2017.redPool], [70, 25]);
  // Outcome space of each current era, computed from the era table itself.
  assert.equal(C(CURRENT_PB_ERA.whitePool, 5) * BigInt(CURRENT_PB_ERA.redPool), 292_201_338n);
  assert.equal(C(CURRENT_MM_ERA.whitePool, 5) * BigInt(CURRENT_MM_ERA.redPool), 290_472_336n);
});

test("eras: tables are contiguous and boundaries are half-open [start, end)", () => {
  for (const table of [POWERBALL_ERAS, MEGAMILLIONS_ERAS]) {
    for (let i = 1; i < table.length; i++) assert.equal(table[i - 1].end, table[i].start);
    assert.equal(table[table.length - 1].end, null);
  }
  assert.equal(eraFor("2015-10-06").whitePool, 59);
  assert.equal(eraFor("2015-10-07").whitePool, 69);
  assert.equal(eraFor("2012-01-14").redPool, 39);
  assert.equal(eraFor("2012-01-15").redPool, 35);
  assert.equal(mmEraFor("2025-04-07").redPool, 25);
  assert.equal(mmEraFor("2025-04-08").redPool, 24);
  assert.equal(mmEraFor("2017-10-30").whitePool, 75);
  assert.equal(mmEraFor("2017-10-31").whitePool, 70);
});

test("eras: a date before the first era is NOT silently assigned to era 0", { todo: "BUG (low): eraFor/mmEraFor fall back to the first era for out-of-range dates instead of signalling an error" }, () => {
  // 1990 predates Powerball; returning the 1992 5/45 era hides a data error.
  assert.notEqual(eraFor("1990-01-01").id, POWERBALL_ERAS[0].id);
});

test("combo universe: index ⇄ digits ⇄ label is a bijection over all 10,000", () => {
  const labels = new Set<string>();
  for (let c = 0; c < 10_000; c++) {
    const d = comboDigits(c);
    assert.equal(d[0] * 1000 + d[1] * 100 + d[2] * 10 + d[3], c);
    assert.equal(comboFromDigits(d), c);
    const s = comboLabel(c);
    assert.equal(s.length, 4);
    assert.equal(parseCombo(s), c);
    labels.add(s);
  }
  assert.equal(labels.size, 10_000);
  assert.equal(parseCombo("42"), null);
  assert.equal(comboFromDigits([1, 2, 3]), null);
  assert.equal(comboFromDigits([1, 2, 3, 10]), null);
});

// ────────────────────────────────────────────────────────────────
// 2. Frequency counts on a toy dataset (hand-checked)
// ────────────────────────────────────────────────────────────────

test("frequency: per-position and across-position digit counts (toy, hand-checked)", () => {
  const draws = [
    pickDraw("2020-01-01", [1, 2, 3]),
    pickDraw("2020-01-02", [1, 1, 0]),
    pickDraw("2020-01-03", [9, 9, 9]),
  ];
  // position 0: 1,1,9   position 1: 2,1,9   position 2: 3,0,9
  const byPos = digitFrequencyByPosition(draws, 3);
  assert.deepEqual(byPos[0].counts, [0, 2, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(byPos[1].counts, [0, 1, 1, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(byPos[2].counts, [1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);
  // across: 0×1, 1×3, 2×1, 3×1, 9×3 → total 9 = 3 draws × 3 positions
  assert.deepEqual(digitFrequencyAcrossPositions(draws), [1, 3, 1, 1, 0, 0, 0, 0, 0, 3]);
  // shapes: [1,2,3] all-diff, [1,1,0] double, [9,9,9] triple
  assert.deepEqual(shapeCounts(draws), { all_diff: 1, double: 1, triple: 1, quad: 0 });
  // sums: 6, 2, 27
  assert.deepEqual(sumDistribution(draws, true), { 6: 1, 2: 1, 27: 1 });
});

test("frequency: white and bonus pools are counted separately (toy)", () => {
  const draws = [ballDraw("2020-01-01", [1, 2, 3, 4, 5], 1), ballDraw("2020-01-04", [1, 10, 20, 30, 69], 26)];
  const w = whiteFrequency(draws, 69);
  assert.equal(w.length, 70);
  assert.equal(w[1], 2);
  assert.equal(w[69], 1);
  assert.equal(w.reduce((a, b) => a + b, 0), 10); // 2 draws × 5 whites
  const r = redFrequency(draws, 26);
  assert.equal(r[1], 1); // the bonus "1" is NOT added to white 1
  assert.equal(r[26], 1);
  assert.equal(r.reduce((a, b) => a + b, 0), 2);
  // An out-of-pool white (70 under a 5/69 matrix) is dropped, not counted.
  const odd = whiteFrequency([ballDraw("2020-01-01", [1, 2, 3, 4, 70], 1)], 69);
  assert.equal(odd.reduce((a, b) => a + b, 0), 4);
});

// ────────────────────────────────────────────────────────────────
// 3. Gaps / waiting times
// ────────────────────────────────────────────────────────────────

test("gaps: current gap = draws since last seen (0 = in latest draw); never seen = N", () => {
  // values per draw: D0{1} D1{2} D2{1} D3{3} D4{1} D5{2}, size 5 (values 0..4), N = 6
  const seq = [[1], [2], [1], [3], [1], [2]];
  const draws = seq.map((v, i) => ({ date: `2020-01-0${i + 1}`, index: i, v }) as unknown as Draw);
  const ex = (d: Draw) => (d as unknown as { v: number[] }).v;
  // value 0: never → 6; value 1 last at 4 → 6-1-4 = 1; value 2 last at 5 → 0;
  // value 3 last at 3 → 2; value 4 never → 6
  assert.deepEqual(currentGapsPerValue(draws, 5, ex), [6, 1, 0, 2, 6]);
  // completed gaps (index differences): value 1 at 0,2,4 → 2,2; value 2 at 1,5 → 4
  assert.deepEqual(gapDistribution(draws, 5, ex), { 2: 2, 4: 1 });
});

test("gaps: a value repeated inside one draw is one appearance, and back-to-back = gap 1", () => {
  const draws = [pickDraw("2020-01-01", [9, 9, 9]), pickDraw("2020-01-02", [9, 0, 0])];
  const dist = gapDistribution(draws, 10, (d) => d.digits ?? []);
  assert.deepEqual(dist, { 1: 1 }); // 9 at draws 0 and 1 → gap 1; 0 seen once
  // ...while the "current gap" convention for 9 after the same history is 0.
  assert.equal(currentGapsPerValue(draws, 10, (d) => d.digits ?? [])[9], 0);
});

test("gaps: completed-gap mean matches the geometric baseline the chart draws (mean 1/p)", () => {
  // GapDistribution.tsx plots p(1-p)^(g-1) for g ≥ 1, whose mean is 1/p.
  // Single value appearing with p = 1/10 → mean completed gap 10 (not 9).
  const rnd = mulberry32(12345);
  const draws: Draw[] = [];
  for (let i = 0; i < 200_000; i++) draws.push({ v: rnd() < 0.1 ? [0] : [] } as unknown as Draw);
  const dist = gapDistribution(draws, 1, (d) => (d as unknown as { v: number[] }).v);
  let n = 0,
    s = 0;
  for (const [g, c] of Object.entries(dist)) {
    n += c;
    s += Number(g) * c;
  }
  const mean = s / n; // SE ≈ sqrt(90/20000) ≈ 0.067
  assert.ok(Math.abs(mean - 10) < 0.3, `mean gap ${mean}`);
  // Pick 3 digit gaps: p = 1 - 0.9^3 = 0.271 → mean 1/0.271 ≈ 3.690
  const rnd2 = mulberry32(777);
  const p3: Draw[] = [];
  for (let i = 0; i < 100_000; i++)
    p3.push(pickDraw("2020-01-01", [0, 0, 0].map(() => Math.floor(rnd2() * 10))));
  const d3 = gapDistribution(p3, 10, (d) => d.digits ?? []);
  let n3 = 0,
    s3 = 0;
  for (const [g, c] of Object.entries(d3)) {
    n3 += c;
    s3 += Number(g) * c;
  }
  assert.ok(Math.abs(s3 / n3 - 1 / (1 - 0.9 ** 3)) < 0.05, `mean digit gap ${s3 / n3}`);
});

// ────────────────────────────────────────────────────────────────
// 4. Coverage
// ────────────────────────────────────────────────────────────────

test("coverage: running unique count and per-year unique (toy)", () => {
  const draws = [
    pickDraw("2019-12-31", [1, 1, 2]),
    pickDraw("2020-01-01", [2, 3, 3]),
    pickDraw("2020-06-01", [9, 1, 0]),
  ];
  assert.deepEqual(cumulativeUniqueCoverage(draws, 10, (d) => d.digits ?? []), [2, 3, 5]); // {1,2} → +3 → +9,0
  assert.deepEqual(perYearCoverage(draws, 10, (d) => d.digits ?? []), [
    { year: 2019, unique: 2, draws: 1 },
    { year: 2020, unique: 5, draws: 2 }, // {2,3,9,1,0}
  ]);
});

// ────────────────────────────────────────────────────────────────
// 5. Checkers / lookup
// ────────────────────────────────────────────────────────────────

test("check: straight vs box vs sum percentile (toy, hand-checked)", () => {
  const draws = [
    pickDraw("2020-01-01", [1, 2, 3]),
    pickDraw("2020-01-02", [3, 2, 1]),
    pickDraw("2020-01-03", [1, 2, 3]),
    pickDraw("2020-01-04", [0, 0, 0]),
  ];
  const r = checkDigits(draws, [1, 2, 3], 3);
  assert.equal(r.exactStraightOccurrences.length, 2);
  assert.equal(r.exactBoxOccurrences, 3);
  assert.equal(r.sum, 6);
  close(r.sumPercentile, 1 / 4); // only the 000 draw (sum 0) is strictly below 6
  const lk = numberLookup(draws, [3, 2, 1]);
  assert.equal(lk.straightCount, 1);
  assert.equal(lk.boxCount, 3);
  assert.equal(lk.root, 6);
});

test("check: Powerball exact-set match is order-independent; bonus handled separately", () => {
  const draws = [ballDraw("2020-01-01", [5, 4, 3, 2, 1], 7), ballDraw("2020-01-04", [1, 2, 3, 4, 5], 8)];
  const r = checkPowerball(draws, [1, 2, 3, 4, 5], 7);
  assert.equal(r.fiveWhiteMatches, 2);
  assert.equal(r.exactJackpotMatches.length, 1);
  assert.equal(r.redCount, 1);
});

test("digital root: hand values", () => {
  const cases: [number, number][] = [[0, 0], [9, 9], [10, 1], [18, 9], [26, 8], [27, 9], [36, 9]];
  for (const [n, r] of cases) assert.equal(digitalRoot(n), r, `dr(${n})`);
});

// ────────────────────────────────────────────────────────────────
// 6. Theoretical baselines vs brute-force enumeration
// ────────────────────────────────────────────────────────────────

/** Independent repeat-pattern classifier. */
function patternOf(d: number[]): string {
  const counts = new Map<number, number>();
  for (const v of d) counts.set(v, (counts.get(v) ?? 0) + 1);
  const c = [...counts.values()].sort((a, b) => b - a).join("");
  return (
    {
      "111": "single", "21": "double", "3": "triple",
      "1111": "no-match", "211": "single-double", "22": "double-double", "31": "triple", "4": "quad",
    } as Record<string, string>
  )[c];
}

for (const P of [3, 4] as const) {
  test(`box-type theory for Pick ${P} equals exact enumeration of all ${10 ** P} outcomes`, () => {
    const outcomes = allOutcomes(P);
    const tally: Record<string, number> = {};
    for (const o of outcomes) tally[patternOf(o)] = (tally[patternOf(o)] ?? 0) + 1;
    const draws = outcomes.map((o) => pickDraw("2020-01-01", o));
    const res = boxTypeBreakdown(draws, P);
    let sumExpected = 0;
    for (const row of res) {
      close(row.expected, tally[row.type] / 10 ** P);
      assert.equal(row.count, tally[row.type]);
      sumExpected += row.expected;
    }
    close(sumExpected, 1);
  });

  test(`pair co-occurrence baseline 1 − 2·0.9^P + 0.8^P matches enumeration (Pick ${P})`, () => {
    const outcomes = allOutcomes(P);
    const pAB = 1 - 2 * 0.9 ** P + 0.8 ** P; // formula used in PairsView.tsx
    const { matrix } = pairFrequency(outcomes.map((o) => pickDraw("2020-01-01", o)));
    for (let a = 0; a < 10; a++)
      for (let b = a + 1; b < 10; b++) close(matrix[a][b] / 10 ** P, pAB);
  });

  test(`carryover expected overlap 10·(1−0.9^P)² equals exact E over all ordered pairs (Pick ${P})`, () => {
    // E[|distinct(A) ∩ distinct(B)|] for A, B independent uniform.
    const masks = allOutcomes(P).map(digitMask);
    const hist = new Map<number, number>();
    for (const m of masks) hist.set(m, (hist.get(m) ?? 0) + 1);
    let num = 0;
    for (const [ma, ca] of hist) for (const [mb, cb] of hist) num += ca * cb * popcount(ma & mb);
    const exact = num / (masks.length * masks.length);
    const code = carryoverAnalysis(allOutcomes(P).map((o) => pickDraw("2020-01-01", o))).expectedOverlap;
    close(code, exact);
  });

  test(
    `mirror carryover chance baseline equals exact P(next draw holds a mirror of a previous digit) (Pick ${P})`,
    () => {
      const masks = allOutcomes(P).map(digitMask);
      const hist = new Map<number, number>();
      for (const m of masks) hist.set(m, (hist.get(m) ?? 0) + 1);
      let hit = 0;
      for (const [ma, ca] of hist) for (const [mb, cb] of hist) if (mirrorMask(ma) & mb) hit += ca * cb;
      const exact = hit / (masks.length * masks.length); // Pick 3: 0.60751, Pick 4: 0.8044975
      // The baseline is conditioned on each PREVIOUS draw, so make every outcome a
      // previous draw exactly once: all outcomes, then one trailing draw.
      const seq = [...allOutcomes(P), allOutcomes(P)[0]].map((o) => pickDraw("2020-01-01", o));
      const code = mirrorCarryover(seq).expectedRate;
      close(code, exact, 1e-6); // code: Pick 3 ≈ 0.5754 (−3.2 pts), Pick 4 ≈ 0.7653 (−3.9 pts)
    },
  );
}

// ────────────────────────────────────────────────────────────────
// 7. Formula Lab backtester
// ────────────────────────────────────────────────────────────────

const P3 = "wi-pick3" as Game;
const P4 = "wi-pick4" as Game;

test("formula: hits counted on a hand-built sequence; straight chance = |C|/10^P", () => {
  // mirror of 123 = 678; of 678 = 123
  const draws = [
    pickDraw("2020-01-01", [1, 2, 3]),
    pickDraw("2020-01-02", [6, 7, 8]), // straight hit
    pickDraw("2020-01-03", [3, 2, 1]), // box hit only (123 multiset)
    pickDraw("2020-01-04", [0, 0, 0]), // miss
  ];
  const rule: Rule = { game: P3, steps: [{ op: "mirror", sources: [0, 1, 2] }], target: "straight" };
  const r = backtestRule(draws, rule);
  assert.equal(r.transitions, 3);
  assert.equal(r.straightHits, 1);
  assert.equal(r.boxHits, 2);
  close(r.meanCandidates, 1);
  close(r.straightChance, 1 / 1000);
  // split halves partition the transitions exactly once
  assert.equal(r.splitTest!.firstHalf.transitions + r.splitTest!.secondHalf.transitions, r.transitions);
});

test("formula: box chance for a single-candidate bijective rule = E[perms]/1000 = 5.14/1000", () => {
  // E over uniform ordered x of #orderings of x's multiset: 0.72·6 + 0.27·3 + 0.01·1 = 5.14
  // Every outcome appears exactly once as a PREVIOUS draw (plus one trailing draw).
  const draws = [...allOutcomes(3), [0, 0, 0]].map((o) => pickDraw("2020-01-01", o));
  const r = backtestRule(draws, { game: P3, steps: [{ op: "mirror", sources: [0, 1, 2] }], target: "straight" });
  close(r.boxChance, 5.14 / 1000);
  // Pick 4, single transition: mirror of 1234 is 6789 — four distinct digits,
  // so its box class holds 4! = 24 of the 10,000 outcomes. (Averaged over all
  // previous draws it would be 0.504·24 + 0.432·12 + 0.027·6 + 0.036·4 + 0.001·1 = 17.587.)
  const d4 = [pickDraw("2020-01-01", [1, 2, 3, 4]), pickDraw("2020-01-02", [5, 6, 7, 8])];
  close(backtestRule(d4, { game: P4, steps: [{ op: "mirror", sources: [0, 1, 2, 3] }], target: "straight" }).boxChance, 24 / 10000);
});

test(
  "formula: box chance for an anchor rule equals the exact union of box classes (Pick 3, anchor P1)",
  () => {
    // Anchor P1 = a, vary P2,P3 → 100 candidates. A next draw box-matches some
    // candidate iff it contains digit a somewhere: 1000 − 9³ = 271 outcomes.
    const prev = [4, 0, 0];
    const rule: Rule = { game: P3, steps: [{ op: "anchor", sources: [0] }], target: "straight" };
    const cands = generateCandidates(rule, prev);
    assert.equal(cands.length, 100);
    const keys = new Set(cands.map((c) => c.slice().sort().join("")));
    let boxable = 0;
    for (const o of allOutcomes(3)) if (keys.has(o.slice().sort().join(""))) boxable++;
    assert.equal(boxable, 271); // independent check of the enumeration
    const draws = [pickDraw("2020-01-01", prev), pickDraw("2020-01-02", [9, 9, 9])];
    close(backtestRule(draws, rule).boxChance, 0.271); // code: 100 × 5.14 / 1000 = 0.514
  },
);

test(
  "formula: box chance is a probability (≤ 1) even for large candidate sets (Pick 4, anchor P1)",
  () => {
    const rule: Rule = { game: P4, steps: [{ op: "anchor", sources: [0] }], target: "straight" };
    const draws = [pickDraw("2020-01-01", [1, 2, 3, 4]), pickDraw("2020-01-02", [5, 6, 7, 8])];
    const r = backtestRule(draws, rule);
    assert.ok(r.boxChance <= 1, `boxChance = ${r.boxChance}`);
  },
);

test(
  "formula: rates use only scored transitions as the denominator",
  () => {
    const draws = [
      pickDraw("2020-01-01", [1, 2, 3]),
      pickDraw("2020-01-02", [6, 7, 8]),
      { ...pickDraw("2020-01-03", [1, 2, 3]), digits: undefined } as Draw,
    ];
    const r = backtestRule(draws, { game: P3, steps: [{ op: "mirror", sources: [0, 1, 2] }], target: "straight" });
    // one scorable transition, one hit → straightRate must be 1, not 1/2
    assert.equal(r.straightRate, 1);
  },
);

// ────────────────────────────────────────────────────────────────
// 8. Combination index
// ────────────────────────────────────────────────────────────────

test("combo index: counts, drawsSince, mean/median/mode (toy)", () => {
  const draws = [
    pickDraw("2020-01-01", [0, 0, 4, 2]),
    pickDraw("2020-01-02", [0, 0, 4, 2]),
    pickDraw("2020-01-03", [9, 9, 9, 9]),
  ];
  const idx = buildComboIndex([{ game: "ny-pick4" as Game, draws }], { stream: "all" });
  assert.equal(idx.countOf(42), 2);
  assert.equal(idx.countOf(9999), 1);
  assert.equal(idx.stats(42).drawsSince, 1); // same convention as currentGapsPerValue
  assert.equal(idx.stats(9999).drawsSince, 0);
  const dist = idx.distribution();
  assert.deepEqual(dist.histogram, [9998, 1, 1]);
  close(dist.meanCount, 3 / 10000);
  assert.equal(dist.medianCount, 0);
  assert.equal(dist.seen, 2);
});

// ────────────────────────────────────────────────────────────────
// 9. Parsers
// ────────────────────────────────────────────────────────────────

test("parsers: Powerball whites sorted, era tagged by draw date, bonus kept separate", () => {
  const csv = "Draw Date,W1,W2,W3,W4,W5,PB\n03-10-2015,59,1,30,2,10,35\n07-10-2015,69,5,1,40,22,26\n";
  const { draws } = parsePowerball(csv); // DD-MM-YYYY
  assert.equal(draws.length, 2);
  assert.deepEqual(draws[0].whites, [1, 2, 10, 30, 59]);
  assert.equal(draws[0].era, "2012-01-15");
  assert.equal(draws[1].era, "2015-10-07");
  assert.equal(draws[1].special, 26);
});

test("parsers: pick rows sorted midday before evening on the same day", () => {
  const csv = "Draw Date,Draw,D1,D2,D3\n01-02-2020,Evening,1,2,3\n01-02-2020,Midday,4,5,6\n";
  const { draws } = parsePick(csv, "pick3");
  assert.deepEqual(draws.map((d) => d.stream), ["midday", "evening"]);
  assert.deepEqual(draws.map((d) => d.index), [0, 1]);
});

test(
  "parsers: a white ball outside the era's pool (or a duplicate white) is rejected",
  { todo: "BUG (low, data validation): parsers.ts only checks 1..99; out-of-era values are later dropped silently by whiteFrequency" },
  () => {
    const csv = "07-10-2015,70,5,1,40,22,26\n07-10-2016,5,5,1,40,22,26\n";
    const { draws } = parsePowerball(csv);
    assert.equal(draws.length, 0);
  },
);

// ────────────────────────────────────────────────────────────────
// 10. Property-style invariants (seeded)
// ────────────────────────────────────────────────────────────────

test("property: count invariants hold on 300 seeded random datasets", () => {
  const rnd = mulberry32(20261215);
  const ri = (n: number) => Math.floor(rnd() * n);
  for (let iter = 0; iter < 300; iter++) {
    const P = rnd() < 0.5 ? 3 : 4;
    const n = 1 + ri(200);
    const draws: Draw[] = [];
    for (let i = 0; i < n; i++)
      draws.push(pickDraw(`2020-01-${String(1 + (i % 28)).padStart(2, "0")}`, Array.from({ length: P }, () => ri(10))));

    // Σ per-position counts = draws × positions, and each position sums to draws
    const byPos = digitFrequencyByPosition(draws, P);
    for (const row of byPos) assert.equal(row.counts.reduce((a, b) => a + b, 0), n);
    assert.equal(digitFrequencyAcrossPositions(draws).reduce((a, b) => a + b, 0), n * P);

    // box-type buckets partition the draws
    assert.equal(boxTypeBreakdown(draws, P as 3 | 4).reduce((a, r) => a + r.count, 0), n);

    // gaps: Σ completed gaps over all values = Σ (appearances − 1); current gap ∈ [0, N]
    const ex = (d: Draw) => d.digits ?? [];
    const dist = gapDistribution(draws, 10, ex);
    const appear = new Array(10).fill(0);
    for (const d of draws) for (const v of new Set(d.digits)) appear[v]++;
    const expectedGaps = appear.reduce((a, c) => a + Math.max(0, c - 1), 0);
    assert.equal(Object.values(dist).reduce((a, b) => a + b, 0), expectedGaps);
    for (const g of currentGapsPerValue(draws, 10, ex)) assert.ok(g >= 0 && g <= n);

    // coverage is non-decreasing and ends at the number of distinct digits seen
    const cov = cumulativeUniqueCoverage(draws, 10, ex);
    for (let i = 1; i < cov.length; i++) assert.ok(cov[i] >= cov[i - 1]);
    assert.equal(cov[cov.length - 1], appear.filter((c) => c > 0).length);

    // Pick 4 combo index: counts sum to draws
    if (P === 4) {
      const idx = buildComboIndex([{ game: "ny-pick4" as Game, draws }], { stream: "all" });
      let s = 0;
      for (let c = 0; c < 10_000; c++) s += idx.counts[c];
      assert.equal(s, n);
      assert.equal(idx.totalDraws, n);
    }

    // ball game: Σ white counts = draws × 5 when whites are distinct and in range
    const balls: Draw[] = [];
    for (let i = 0; i < n; i++) {
      const set = new Set<number>();
      while (set.size < 5) set.add(1 + ri(69));
      balls.push(ballDraw("2020-01-01", [...set], 1 + ri(26)));
    }
    assert.equal(whiteFrequency(balls, 69).reduce((a, b) => a + b, 0), n * 5);
    assert.equal(redFrequency(balls, 26).reduce((a, b) => a + b, 0), n);
  }
});
