/**
 * Randomness observatory: runs every test in lib/stats/randomness.ts over
 * the published datasets and writes lib/data/randomness.json for /randomness.
 *
 *   npm run randomness
 *
 * Reproducible: same datasets in (their SHA-256 is recorded), same results
 * out. Monte Carlo tests use a seed derived from BASE_SEED and the test id.
 *
 * What is tested
 *   Digit games, per draw stream (midday, evening, …), chronological:
 *     uniformity   — each position's digits vs 1/10 each           χ²(9)
 *     serial       — digit at a position vs the same position in
 *                    the next draw of the same stream               χ²(81)
 *     within-draw  — adjacent positions in the same draw            χ²(81)
 *   Ball games, per rule era (pool sizes differ between eras):
 *     white balls  — counts vs n·5/N, Monte Carlo null
 *     special ball — counts vs n/N                                  χ²(N−1)
 *
 * Excluded observations (counted and published per test):
 *   - every record on a date where a stream has two different results
 *     (e.g. North Carolina promotion "double draws"): the regular draw
 *     can't be identified, so neither is used;
 *   - for serial tests, pairs more than MAX_PAIR_GAP_DAYS apart: something
 *     is missing between them, so they are not consecutive draws.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeDrawFile } from "../lib/draw-codec";
import { ALL_GAMES, type Draw, type Game } from "../lib/types";
import { POWERBALL_ERAS } from "../lib/ingest/eras";
import { MEGAMILLIONS_ERAS } from "../lib/ingest/megamillions-eras";
import { bhAdjust, holmAdjust } from "../lib/stats/chisq";
import {
  ballFrequencyMonteCarlo,
  independenceTest,
  seedFor,
  uniformityTest,
  type TestResult,
} from "../lib/stats/randomness";

export const METHOD_VERSION = "randomness-v1";
const BASE_SEED = 20261223;
const MC_REPS = 2000;
const MAX_PAIR_GAP_DAYS = 3;
const ALPHA = 0.05;

const ROOT = process.cwd();
const DATA = join(ROOT, "lib", "data");
const DAY = 86_400_000;
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export type Family = "uniformity" | "serial" | "within-draw" | "white-balls" | "special-ball";
export type ObservatoryTest = TestResult & {
  id: string;
  game: Game;
  family: Family;
  /** Stream for digit games; rule-era label for ball games. */
  stream: string;
  /** e.g. "position 2", "positions 1–2", "5/69 + 1/26". */
  scope: string;
  from: string;
  to: string;
  excluded: number;
  pHolm?: number | null;
  pBH?: number | null;
};

const zeros = (r: number, c: number) => Array.from({ length: r }, () => new Array<number>(c).fill(0));

function digitTests(game: Game, draws: Draw[]): ObservatoryTest[] {
  const out: ObservatoryTest[] = [];
  const byStream = new Map<string, Draw[]>();
  for (const d of draws) (byStream.get(d.stream ?? "other") ?? byStream.set(d.stream ?? "other", []).get(d.stream ?? "other")!).push(d);

  for (const [stream, all] of byStream) {
    // Exclude dates with more than one result in this stream.
    const perDate = new Map<string, number>();
    for (const d of all) perDate.set(d.date, (perDate.get(d.date) ?? 0) + 1);
    const seq = all.filter((d) => perDate.get(d.date) === 1).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const excluded = all.length - seq.length;
    if (seq.length === 0) continue;
    const P = seq[0].digits!.length;
    const from = seq[0].date;
    const to = seq[seq.length - 1].date;
    const base = { game, stream, from, to };

    for (let p = 0; p < P; p++) {
      const counts = new Array(10).fill(0);
      for (const d of seq) counts[d.digits![p]]++;
      out.push({ ...base, id: `${game}|${stream}|uniformity|${p + 1}`, family: "uniformity", scope: `position ${p + 1}`, excluded, ...uniformityTest(counts) });
    }

    let gapSkips = 0;
    const serial = Array.from({ length: P }, () => zeros(10, 10));
    for (let i = 1; i < seq.length; i++) {
      if ((toUtc(seq[i].date) - toUtc(seq[i - 1].date)) / DAY > MAX_PAIR_GAP_DAYS) {
        gapSkips++;
        continue;
      }
      for (let p = 0; p < P; p++) serial[p][seq[i - 1].digits![p]][seq[i].digits![p]]++;
    }
    for (let p = 0; p < P; p++) {
      out.push({ ...base, id: `${game}|${stream}|serial|${p + 1}`, family: "serial", scope: `position ${p + 1}, draw to next draw`, excluded: excluded + gapSkips, ...independenceTest(serial[p]) });
    }

    for (let p = 0; p + 1 < P; p++) {
      const t = zeros(10, 10);
      for (const d of seq) t[d.digits![p]][d.digits![p + 1]]++;
      out.push({ ...base, id: `${game}|${stream}|within-draw|${p + 1}-${p + 2}`, family: "within-draw", scope: `positions ${p + 1}–${p + 2}`, excluded, ...independenceTest(t) });
    }
  }
  return out;
}

function ballTests(game: Game, draws: Draw[]): ObservatoryTest[] {
  const eras = game === "powerball" ? POWERBALL_ERAS : MEGAMILLIONS_ERAS;
  const out: ObservatoryTest[] = [];
  for (const era of eras) {
    const inEra = draws
      .filter((d) => d.date >= era.start && (!era.end || d.date < era.end))
      .filter((d) => Array.isArray(d.whites) && d.whites.length === 5 && typeof d.special === "number")
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    if (inEra.length === 0) continue;
    const base = { game, stream: era.label, from: inEra[0].date, to: inEra[inEra.length - 1].date, excluded: 0 };
    const idW = `${game}|${era.id}|white-balls`;
    out.push({
      ...base,
      id: idW,
      family: "white-balls",
      scope: `white balls 1–${era.whitePool}`,
      ...ballFrequencyMonteCarlo(inEra.map((d) => d.whites!), era.whitePool, 5, MC_REPS, seedFor(idW, BASE_SEED)),
    });
    const special = new Array(era.redPool).fill(0);
    for (const d of inEra) special[d.special! - 1]++;
    out.push({ ...base, id: `${game}|${era.id}|special-ball`, family: "special-ball", scope: `special ball 1–${era.redPool}`, ...uniformityTest(special) });
  }
  return out;
}

function main() {
  const t0 = Date.now();
  const tests: ObservatoryTest[] = [];
  const datasets: { game: Game; sha256: string; records: number }[] = [];
  for (const game of ALL_GAMES) {
    const raw = readFileSync(join(DATA, `${game}.json`), "utf8");
    const draws = decodeDrawFile(JSON.parse(raw));
    datasets.push({ game, sha256: createHash("sha256").update(raw).digest("hex"), records: draws.length });
    tests.push(...(game === "powerball" || game === "megamillions" ? ballTests(game, draws) : digitTests(game, draws)));
  }

  const run = tests.filter((t) => t.p !== null);
  const holm = holmAdjust(run.map((t) => t.p!));
  const bh = bhAdjust(run.map((t) => t.p!));
  run.forEach((t, i) => {
    t.pHolm = holm[i];
    t.pBH = bh[i];
  });
  const histogram = new Array(10).fill(0);
  for (const t of run) histogram[Math.min(9, Math.floor(t.p! * 10))]++;

  const round = (v: number | null | undefined, d = 6) => (v == null ? v : Number(v.toPrecision(d)));
  const report = {
    methodVersion: METHOD_VERSION,
    generatedAt: new Date().toISOString(),
    alpha: ALPHA,
    baseSeed: BASE_SEED,
    monteCarloReps: MC_REPS,
    maxPairGapDays: MAX_PAIR_GAP_DAYS,
    runtime: { node: process.version },
    datasets,
    summary: {
      tests: tests.length,
      run: run.length,
      insufficient: tests.length - run.length,
      rawBelowAlpha: run.filter((t) => t.p! < ALPHA).length,
      expectedBelowAlphaIfAllNull: ALPHA * run.length,
      holmBelowAlpha: run.filter((t) => t.pHolm! < ALPHA).length,
      bhBelowAlpha: run.filter((t) => t.pBH! < ALPHA).length,
      pHistogram: histogram,
    },
    tests: tests.map((t) => ({
      ...t,
      statistic: round(t.statistic),
      p: round(t.p),
      pHolm: round(t.pHolm),
      pBH: round(t.pBH),
      w: round(t.w, 4),
      cramerV: round(t.cramerV, 4),
      mdeW: round(t.mdeW, 4),
      minExpected: round(t.minExpected, 4),
    })),
  };
  writeFileSync(join(DATA, "randomness.json"), JSON.stringify(report));
  const s = report.summary;
  console.log(
    `Randomness (${METHOD_VERSION}): ${s.run} tests run, ${s.insufficient} not run (sample too small). ` +
      `p < ${ALPHA}: ${s.rawBelowAlpha} (≈${s.expectedBelowAlphaIfAllNull.toFixed(1)} expected by chance alone); ` +
      `after Holm: ${s.holmBelowAlpha}; after Benjamini–Hochberg: ${s.bhBelowAlpha}. ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  );
}

main();
