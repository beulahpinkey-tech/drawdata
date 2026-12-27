/**
 * Volume VI: computes every number in PAPER.md and writes the paper.
 *
 *   npx tsx research/volume-06/run.ts            rebuild results.json + PAPER.md
 *   npx tsx research/volume-06/run.ts --snapshot also re-freeze the observed p-values
 *
 * Part A re-analyses frozen p-values from the Randomness Observatory
 * (observed-pvalues.json, tied to a dataset version). Part B repeats the
 * site's seeded experiments over REPS seeds. Same inputs, same paper.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { falseDiscoveries, gamblersFallacy, optionalStopping, overfitting, selectionBias } from "../../lib/lab/experiments";
import { bhAdjust, chiSquareSf, holmAdjust } from "../../lib/stats/chisq";
import { binomTestTwoSided } from "../../lib/stats/binomial";
import { paper } from "./paper";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const SNAP = join(HERE, "observed-pvalues.json");
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const save = (name: string, v: unknown) => writeFileSync(join(HERE, name), typeof v === "string" ? v : JSON.stringify(v, null, 1) + "\n");

if (process.argv.includes("--snapshot") || !existsSync(SNAP)) {
  const r = read(join(ROOT, "lib", "data", "randomness.json"));
  const m = read(join(ROOT, "public", "research", "manifest.json"));
  save("observed-pvalues.json", {
    datasetVersion: m.version,
    records: m.records,
    datasets: m.datasets.length,
    method: r.methodVersion,
    notRun: r.summary.insufficient,
    tests: r.tests.filter((t: any) => t.p !== null).map((t: any) => ({ id: t.id, family: t.family, n: t.n, p: t.p, w: t.w, mdeW: t.mdeW })),
  });
}

// ── Part A: observed ───────────────────────────────────────────────
const snap = read(SNAP);
const ps: number[] = snap.tests.map((t: any) => t.p);
const below = (xs: number[]) => xs.filter((p) => p < 0.05).length;
const bins = new Array<number>(10).fill(0);
for (const p of ps) bins[Math.min(9, Math.floor(p * 10))]++;
const e = ps.length / 10;
const x2 = bins.reduce((a, o) => a + (o - e) ** 2 / e, 0);
const mde = snap.tests.map((t: any) => t.mdeW).filter((v: number | null) => v !== null).sort((a: number, b: number) => a - b);
const observed = {
  datasetVersion: snap.datasetVersion,
  records: snap.records,
  datasets: snap.datasets,
  tests: ps.length,
  notRun: snap.notRun,
  raw: below(ps),
  expected: ps.length * 0.05,
  rawBinomialP: binomTestTwoSided(below(ps), ps.length, 0.05),
  holm: below(holmAdjust(ps)),
  bh: below(bhAdjust(ps)),
  smallest: Math.min(...ps),
  bins,
  flatnessP: chiSquareSf(x2, 9),
  mdeMedian: mde[Math.floor(mde.length / 2)],
  mdeMin: mde[0],
  mdeMax: mde[mde.length - 1],
};

// ── Part B: simulated ──────────────────────────────────────────────
const REPS = 400;
const FIRST_SEED = 6_000_000;
const seeds = Array.from({ length: REPS }, (_, i) => FIRST_SEED + i);
const summary = (xs: number[]) => {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const se = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) / n);
  return { mean, lo: mean - 1.96 * se, hi: mean + 1.96 * se };
};
const over = seeds.map((s) => overfitting(s));
const sel = seeds.map((s) => selectionBias(s));
const disc = seeds.map((s) => falseDiscoveries(s, 200, 1000));
const stopSeeds = seeds.slice(0, 50);
const stop = stopSeeds.map((s) => optionalStopping(s));
const gam = seeds.slice(0, 50).map((s) => gamblersFallacy(s));
// The 30+ interval in the first 50 seeds just excluded 10%, so it was repeated once
// on fresh seeds with a size fixed beforehand. Both results are reported.
const FOLLOW_UP = { firstSeed: 7_000_000, reps: 400 };
const again = Array.from({ length: FOLLOW_UP.reps }, (_, i) => gamblersFallacy(FOLLOW_UP.firstSeed + i));
const simulated = {
  reps: REPS,
  firstSeed: FIRST_SEED,
  overfitting: {
    trainHits: summary(over.map((o) => o.trainHits)),
    testHits: summary(over.map((o) => o.testHits)),
    looksSignificant: over.filter((o) => o.trainP < 0.05).length / REPS,
    significantAfterBonferroni: over.filter((o) => o.trainPAdjusted < 0.05).length / REPS,
  },
  selection: { everyone: summary(sel.map((s) => s.everyone)), told: summary(sel.map((s) => s.told)), next: summary(sel.map((s) => s.toldNext)) },
  discoveries: {
    tests: 200,
    raw: summary(disc.map((d) => d.raw)),
    anyRaw: disc.filter((d) => d.raw > 0).length / REPS,
    anyHolm: disc.filter((d) => d.holm > 0).length / REPS,
    anyBh: disc.filter((d) => d.bh > 0).length / REPS,
  },
  stopping: { sets: stopSeeds.length, studies: stop[0].studies, looks: stop[0].looks, atEnd: summary(stop.map((s) => s.atEnd)), ever: summary(stop.map((s) => s.ever)) },
  gambler: [0, 1, 2, 3].map((k) => ({ absent: gam[0][k].absent, rate: summary(gam.map((g) => g[k].rate)) })),
  gamblerFollowUp: { ...FOLLOW_UP, rate: summary(again.map((g) => g[3].rate)) },
};

const results = { observed, simulated };
export type Volume6 = typeof results;
save("results.json", results);
save("PAPER.md", paper(results));
const files = ["PAPER.md", "results.json", "observed-pvalues.json", "references.bib", "run.ts", "paper.ts", "CITATION.cff", "zenodo-draft.json", "README.md"].filter((f) => existsSync(join(HERE, f)));
save("SHA256SUMS", files.map((f) => `${createHash("sha256").update(readFileSync(join(HERE, f), "utf8").replace(/\r\n/g, "\n")).digest("hex")}  ${f}`).join("\n") + "\n");
console.log(`Volume VI: ${observed.tests} observed tests, ${REPS} simulated repetitions → results.json, PAPER.md, SHA256SUMS`);
