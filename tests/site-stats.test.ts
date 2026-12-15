// Guards for the computed site-wide figures and the data-quality report.
// Expected values are derived from lib/data/meta.json and the raw CSVs directly
// (independently of lib/site-stats.ts), so drift in either is caught.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { SITE_STATS, floorTo, drawsPhrase, inWords, listJoin } from "../lib/site-stats";

const meta = JSON.parse(readFileSync(join(process.cwd(), "lib/data/meta.json"), "utf8"));
const games = Object.entries(meta).filter(([, v]: any) => v && typeof v === "object" && typeof v.count === "number") as [string, any][];

test("totals match meta.json", () => {
  assert.equal(SITE_STATS.totalDraws, games.reduce((a, [, v]) => a + v.count, 0));
  assert.equal(SITE_STATS.gameCount, games.length);
  const states = new Set(games.filter(([g]) => /-pick[34]$/.test(g)).map(([g]) => g.split("-")[0]));
  assert.equal(SITE_STATS.stateCount, states.size);
});

test("oldest-series claims point at the genuinely oldest datasets", () => {
  const digit = games.filter(([g]) => /-pick[34]$/.test(g)).sort((a, b) => (a[1].earliest < b[1].earliest ? -1 : 1));
  assert.equal(SITE_STATS.oldestDigit.game, digit[0][0]);
  const p3 = digit.filter(([g]) => g.endsWith("pick3"));
  assert.equal(SITE_STATS.oldestPick3.game, p3[0][0]);
});

test("'more than N' phrasing is always literally true", () => {
  const n = Number(drawsPhrase().replace(/[^\d]/g, ""));
  assert.ok(n <= SITE_STATS.totalDraws && SITE_STATS.totalDraws - n < 10_000);
  assert.equal(floorTo(356_146, 10_000), 350_000);
  assert.equal(inWords(14), "fourteen");
  assert.equal(listJoin(["A", "B", "C"]), "A, B and C");
});

test("no page hard-codes a state count, draw total or 'deepest' claim", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) {
        // Copy only: drop block comments and // comments (which may cite old wording).
        const src = readFileSync(p, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
        const bad = src.match(/\b(five|six|ten|twelve|fourteen) states\b|\b\d{3},000\+? draws\b|deepest (record|history)|Eight views/i);
        if (bad) offenders.push(`${p}: "${bad[0]}"`);
      }
    }
  };
  for (const d of ["app", "components"]) walk(join(process.cwd(), d));
  assert.deepEqual(offenders, []);
});

test("Wisconsin single-draw era is filed as Evening, never Midday", () => {
  for (const f of ["data/wi/pick3.csv", "data/wi/pick4.csv"]) {
    for (const line of readFileSync(join(process.cwd(), f), "utf8").split(/\r?\n/)) {
      const m = line.match(/^(\d{2})-(\d{2})-(\d{4}),([^,]*)/);
      if (!m) continue;
      const iso = `${m[3]}-${m[2]}-${m[1]}`;
      if (iso < "2020-06-14") assert.equal(m[4], "Evening", `${f} ${iso}`);
    }
  }
});

test("data-quality report: no hard failures in what we publish", () => {
  const q = JSON.parse(readFileSync(join(process.cwd(), "lib/data/quality.json"), "utf8"));
  assert.equal(q.totals.hardFailures, 0, JSON.stringify(q.games.filter((g: any) => g.failures.length).map((g: any) => [g.game, g.failures])));
  assert.equal(q.totals.records, SITE_STATS.totalDraws);
});

test("no combination generator or recommendation UI in the site", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) {
        const src = readFileSync(p, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
        const bad = src.match(/Generate \d|generateExploratory|model selections?|time since last hit|dormancy/i);
        if (bad) offenders.push(`${p}: "${bad[0]}"`);
      }
    }
  };
  for (const d of ["app", "components", "lib"]) walk(join(process.cwd(), d));
  assert.deepEqual(offenders, []);
});
