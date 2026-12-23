/** Inferred draw calendars (lib/quality/calendar.ts) on synthetic schedules. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { candidateRuns, inferCalendar, recurringMonthDays } from "../lib/quality/calendar";

const DAY = 86_400_000;
function days(from: string, to: string, keep: (iso: string, weekday: number) => boolean = () => true): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) {
    const iso = new Date(t).toISOString().slice(0, 10);
    if (keep(iso, new Date(t).getUTCDay())) out.push(iso);
  }
  return out;
}

test("a daily game with three days missing yields exactly those three candidates", () => {
  const holes = new Set(["2024-03-05", "2024-03-06", "2024-08-20"]);
  const r = inferCalendar(days("2024-01-01", "2024-12-31", (d) => !holes.has(d)));
  assert.deepEqual(r.candidates, [...holes].sort());
  assert.equal(r.scheduledDays, 366);
});

test("a Mon/Wed/Sat game is not charged for the other weekdays", () => {
  const r = inferCalendar(days("2023-01-01", "2024-12-31", (_, w) => w === 1 || w === 3 || w === 6));
  assert.equal(r.candidates.length, 0);
  assert.equal(r.offScheduleRecords, 0);
});

test("a weekday added mid-year is scheduled from its own quarter, not backdated", () => {
  // Sundays only from 2024-07-01; Mon–Sat all year
  const r = inferCalendar(days("2024-01-01", "2024-12-31", (d, w) => w !== 0 || d >= "2024-07-01"));
  assert.equal(r.candidates.length, 0);
});

test("recurring month-days are surfaced (no-draw holidays)", () => {
  const all = days("2018-01-01", "2023-12-31", (d) => d.slice(5) !== "12-25");
  const r = inferCalendar(all);
  assert.equal(r.candidates.length, 6);
  assert.deepEqual(recurringMonthDays(r.candidates), [{ monthDay: "12-25", count: 6 }]);
});

test("candidate runs group consecutive scheduled days with no record between them", () => {
  const recs = days("2024-01-01", "2024-01-31", (d) => !["2024-01-10", "2024-01-11", "2024-01-12", "2024-01-20"].includes(d));
  const r = inferCalendar(recs);
  assert.deepEqual(candidateRuns(r.candidates, recs), [
    { from: "2024-01-10", to: "2024-01-12", days: 3 },
    { from: "2024-01-20", to: "2024-01-20", days: 1 },
  ]);
});
