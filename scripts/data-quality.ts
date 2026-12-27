/**
 * Data-quality report: measured integrity checks over the datasets the site
 * actually serves (lib/data/<game>.json, written by scripts/precompute.ts).
 *
 *   npm run quality            → writes lib/data/quality.json, prints a summary
 *   npm run quality -- --strict → also exits 1 on any hard failure
 *
 * Everything here is a MEASUREMENT. Nothing is estimated, interpolated or
 * filled in. Missing draws are reported against a schedule INFERRED from each
 * stream's own record (lib/quality/calendar.ts): a scheduled day with no
 * record is a "candidate missing draw" — it may be a hole in our archive, a
 * holiday with no draw, or a suspension, and is listed for review, never
 * classified as a missing draw without an official calendar.
 *
 * Hard failures (would mean corrupted data):
 *   duplicate (date, stream) keys · wrong digit/ball counts · out-of-range
 *   values · repeated white balls · unparseable or future dates
 * Review items (could be legitimate):
 *   unlabelled streams · long runs of calendar days with no record
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeDrawFile } from "../lib/draw-codec";
import { ALL_GAMES, type Draw } from "../lib/types";
import { eraFor } from "../lib/ingest/eras";
import { mmEraFor } from "../lib/ingest/megamillions-eras";
import { candidateRuns, inferCalendar, recurringMonthDays, type CandidateRun } from "../lib/quality/calendar";

const ROOT = process.cwd();
const DATA = join(ROOT, "lib", "data");
const STRICT = process.argv.includes("--strict");
type GapStatus = "no-draw" | "not-scheduled" | "source-lists-none" | "confirmed-missing";
type GapEntry = { game: string; stream: string; from: string; to: string; status: GapStatus; note: string; source: string; checkedOn: string };
const REGISTER: GapEntry[] = JSON.parse(readFileSync(join(process.cwd(), "data", "gap-register.json"), "utf8"));

/** Runs of calendar days with no record longer than this are listed for review. */
export const GAP_REVIEW_DAYS = 7;

const DAY = 86_400_000;
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const todayET = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

export type GapRun = { from: string; to: string; days: number };
export type StreamQuality = {
  stream: string;
  records: number;
  first: string;
  last: string;
  /** Calendar days between first and last (inclusive) with no record in this stream. */
  daysWithoutRecord: number;
  /** Runs longer than GAP_REVIEW_DAYS, longest first (max 10). */
  longGaps: GapRun[];
  /** Inferred-schedule check (see lib/quality/calendar.ts). */
  calendar: {
    scheduledDays: number;
    scheduledWithRecord: number;
    candidateMissing: number;
    /** Candidates on a month-day that recurs in 3+ years (e.g. 12-25): likely no-draw holidays. */
    onRecurringDates: number;
    /** Candidates not explained by a recurring date: the ones worth checking against official records. */
    unexplained: number;
    /** Candidates settled or checked at the source, by outcome (data/gap-register.json). */
    documented: Record<GapStatus, number>;
    offScheduleRecords: number;
    candidatesByYear: Record<string, number>;
    /** Longest runs of consecutive candidates (max 5). */
    topRuns: CandidateRun[];
    /** Month-days that recur among candidates in 3+ years (likely holidays), max 5. */
    recurring: { monthDay: string; count: number }[];
    /** Most recent candidates (max 10), newest first. */
    recent: string[];
  };
};
export type GameQuality = {
  game: string;
  kind: "digit" | "ball";
  records: number;
  first: string;
  last: string;
  ageDays: number;
  checks: {
    /** Same (date, stream) AND same numbers — a copy; always an error. */
    duplicateKeys: number;
    /** Same (date, stream), DIFFERENT numbers — needs a source decision. */
    conflictingSameKey: number;
    invalidShape: number;
    outOfRange: number;
    repeatedWhiteBall: number;
    badDate: number;
    futureDate: number;
    unlabelledStream: number;
  };
  /** Hard failures, human-readable (max 10). */
  failures: string[];
  /** Examples of conflicting same-key records (max 10). */
  conflicts: string[];
  streams: StreamQuality[];
  byYear: Record<string, Record<string, number>>;
};

function gapsFor(dates: string[]): { daysWithoutRecord: number; longGaps: GapRun[] } {
  const uniq = [...new Set(dates)].sort();
  let without = 0;
  const runs: GapRun[] = [];
  for (let i = 1; i < uniq.length; i++) {
    const missing = Math.round((toUtc(uniq[i]) - toUtc(uniq[i - 1])) / DAY) - 1;
    if (missing <= 0) continue;
    without += missing;
    if (missing > GAP_REVIEW_DAYS) {
      runs.push({ from: isoOf(toUtc(uniq[i - 1]) + DAY), to: isoOf(toUtc(uniq[i]) - DAY), days: missing });
    }
  }
  runs.sort((a, b) => b.days - a.days);
  return { daysWithoutRecord: without, longGaps: runs.slice(0, 10) };
}

function analyse(game: string): GameQuality {
  const draws: Draw[] = decodeDrawFile(JSON.parse(readFileSync(join(DATA, `${game}.json`), "utf8")));
  const isBall = game === "powerball" || game === "megamillions";
  const positions = game.endsWith("pick3") ? 3 : 4;
  const c = { duplicateKeys: 0, conflictingSameKey: 0, invalidShape: 0, outOfRange: 0, repeatedWhiteBall: 0, badDate: 0, futureDate: 0, unlabelledStream: 0 };
  const failures: string[] = [];
  const fail = (msg: string) => failures.length < 10 && failures.push(msg);
  const keys = new Map<string, string>();
  const conflicts: string[] = [];
  const byStream = new Map<string, string[]>();
  const byYear: Record<string, Record<string, number>> = {};

  for (const d of draws) {
    const stream = isBall ? "draw" : (d.stream ?? "other");
    const key = `${d.date}|${stream}`;
    const value = isBall ? `${((d as any).whites ?? []).join(" ")}+${(d as any).special}` : (d.digits ?? []).join("");
    const prior = keys.get(key);
    if (prior === value) { c.duplicateKeys++; fail(`duplicate ${key}`); }
    else if (prior !== undefined) { c.conflictingSameKey++; if (conflicts.length < 10) conflicts.push(`${key}: ${prior} / ${value}`); }
    else keys.set(key, value);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || isoOf(toUtc(d.date)) !== d.date) { c.badDate++; fail(`bad date ${d.date}`); continue; }
    if (d.date > todayET) { c.futureDate++; fail(`future date ${d.date}`); }

    if (isBall) {
      const era = game === "powerball" ? eraFor(d.date) : mmEraFor(d.date);
      const w = (d as any).whites as number[] | undefined;
      const s = (d as any).special as number | undefined;
      if (!Array.isArray(w) || w.length !== 5 || typeof s !== "number") { c.invalidShape++; fail(`${d.date}: expected 5 whites + 1 special`); }
      else {
        if (new Set(w).size !== 5) { c.repeatedWhiteBall++; fail(`${d.date}: repeated white ball ${w.join(" ")}`); }
        if (!era) { c.outOfRange++; fail(`${d.date}: before the first rule era`); }
        else if (w.some((x) => !Number.isInteger(x) || x < 1 || x > era.whitePool) || !Number.isInteger(s) || s < 1 || s > era.redPool) {
          c.outOfRange++; fail(`${d.date}: ${w.join(" ")} + ${s} outside era ${era.label}`);
        }
      }
    } else {
      const dg = d.digits ?? [];
      if (dg.length !== positions) { c.invalidShape++; fail(`${key}: ${dg.length} digits, expected ${positions}`); }
      if (dg.some((x) => !Number.isInteger(x) || x < 0 || x > 9)) { c.outOfRange++; fail(`${key}: digit out of 0–9`); }
      if (stream === "other") c.unlabelledStream++;
    }

    (byStream.get(stream) ?? byStream.set(stream, []).get(stream)!).push(d.date);
    const y = d.date.slice(0, 4);
    (byYear[y] ??= {})[stream] = (byYear[y][stream] ?? 0) + 1;
  }

  const dates = draws.map((d) => d.date).sort();
  const streams: StreamQuality[] = [...byStream.entries()].map(([stream, ds]) => {
    const sorted = [...ds].sort();
    const cal = inferCalendar(sorted);
    const recurring = recurringMonthDays(cal.candidates);
    const recurringSet = new Set(recurring.map((r) => r.monthDay));
    const onRecurring = cal.candidates.filter((c) => recurringSet.has(c.slice(5))).length;
    const unexplainedList = cal.candidates.filter((c) => !recurringSet.has(c.slice(5)));
    // Gaps already settled or checked at the source (data/gap-register.json).
    const entryFor = (d: string) => REGISTER.find((r) => r.game === game && r.stream === stream && d >= r.from && d <= r.to);
    const byStatus: Record<GapStatus, number> = { "no-draw": 0, "not-scheduled": 0, "source-lists-none": 0, "confirmed-missing": 0 };
    const undocumented = unexplainedList.filter((d) => {
      const e = entryFor(d);
      if (e) byStatus[e.status]++;
      return !e;
    });
    const candidatesByYear: Record<string, number> = {};
    for (const c of cal.candidates) candidatesByYear[c.slice(0, 4)] = (candidatesByYear[c.slice(0, 4)] ?? 0) + 1;
    return {
      stream,
      records: ds.length,
      first: sorted[0],
      last: sorted[sorted.length - 1],
      ...gapsFor(sorted),
      calendar: {
        scheduledDays: cal.scheduledDays,
        scheduledWithRecord: cal.scheduledWithRecord,
        candidateMissing: cal.candidates.length,
        onRecurringDates: onRecurring,
        unexplained: undocumented.length,
        documented: byStatus,
        offScheduleRecords: cal.offScheduleRecords,
        candidatesByYear,
        topRuns: candidateRuns(undocumented, sorted).slice(0, 5),
        recurring: recurring.slice(0, 5),
        recent: undocumented.slice(-10).reverse(),
      },
    };
  });
  const last = dates[dates.length - 1] ?? "";
  return {
    game,
    kind: isBall ? "ball" : "digit",
    records: draws.length,
    first: dates[0] ?? "",
    last,
    ageDays: last ? Math.round((toUtc(todayET) - toUtc(last)) / DAY) : -1,
    checks: c,
    failures,
    conflicts,
    streams,
    byYear,
  };
}

const sumStatus = (games: GameQuality[], k: GapStatus) =>
  games.reduce((a, g) => a + g.streams.reduce((b, s) => b + s.calendar.documented[k], 0), 0);

function main() {
  const games = ALL_GAMES.map(analyse);
  const hard = (g: GameQuality) =>
    g.checks.duplicateKeys + g.checks.invalidShape + g.checks.outOfRange + g.checks.repeatedWhiteBall + g.checks.badDate + g.checks.futureDate;
  const report = {
    generatedAt: new Date().toISOString(),
    asOfDateET: todayET,
    gapReviewDays: GAP_REVIEW_DAYS,
    totals: {
      games: games.length,
      records: games.reduce((a, g) => a + g.records, 0),
      hardFailures: games.reduce((a, g) => a + hard(g), 0),
      unlabelledStream: games.reduce((a, g) => a + g.checks.unlabelledStream, 0),
      conflictingSameKey: games.reduce((a, g) => a + g.checks.conflictingSameKey, 0),
      longGapRuns: games.reduce((a, g) => a + g.streams.reduce((b, s) => b + s.longGaps.length, 0), 0),
      candidateMissing: games.reduce((a, g) => a + g.streams.reduce((b, s) => b + s.calendar.candidateMissing, 0), 0),
      candidateUnexplained: games.reduce((a, g) => a + g.streams.reduce((b, s) => b + s.calendar.unexplained, 0), 0),
      gapsNoDraw: sumStatus(games, "no-draw") + sumStatus(games, "not-scheduled"),
      gapsSourceListsNone: sumStatus(games, "source-lists-none"),
      gapsConfirmedMissing: sumStatus(games, "confirmed-missing"),
      scheduledDays: games.reduce((a, g) => a + g.streams.reduce((b, s) => b + s.calendar.scheduledDays, 0), 0),
    },
    games,
  };
  writeFileSync(join(DATA, "quality.json"), JSON.stringify(report));

  console.log(`Data quality — ${report.totals.records.toLocaleString("en-US")} records in ${games.length} games (as of ${todayET} ET)`);
  for (const g of games) {
    const gaps = g.streams.flatMap((s) => s.longGaps.map((r) => `${s.stream} ${r.from}→${r.to} (${r.days}d)`));
    console.log(
      `  ${g.game.padEnd(13)} ${String(g.records).padStart(6)}  ${g.first} → ${g.last}  hard=${hard(g)}` +
        (g.checks.conflictingSameKey ? `  conflicting-same-key=${g.checks.conflictingSameKey}` : "") +
        (g.checks.unlabelledStream ? `  unlabelled=${g.checks.unlabelledStream}` : "") +
        `  candidate-missing=${g.streams.reduce((a, s) => a + s.calendar.candidateMissing, 0)}` +
        (gaps.length ? `  long gaps: ${gaps.slice(0, 3).join("; ")}${gaps.length > 3 ? ` (+${gaps.length - 3})` : ""}` : ""),
    );
    for (const f of g.failures) console.log(`      ✗ ${f}`);
  }
  console.log(
    `Hard failures: ${report.totals.hardFailures}. Review items: ${report.totals.conflictingSameKey} conflicting same-key records, ` +
      `${report.totals.longGapRuns} long gaps, ${report.totals.unlabelledStream} unlabelled-stream records, ` +
      `${report.totals.candidateMissing} candidate missing draws on ${report.totals.scheduledDays} inferred scheduled days ` +
      `(${report.totals.gapsNoDraw} settled as no draw due, ${report.totals.gapsSourceListsNone} not listed at the source either, ${report.totals.gapsConfirmedMissing} confirmed missing, ${report.totals.candidateUnexplained} unexplained).`,
  );
  if (STRICT && report.totals.hardFailures > 0) process.exit(1);
}

main();
