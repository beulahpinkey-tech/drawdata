/**
 * Inferred draw calendars: which days a stream was *scheduled* to draw, read
 * off the stream's own record, so that "no record on a scheduled day" can be
 * told apart from "the game doesn't draw that day".
 *
 * Method (per stream):
 *   1. Split the stream's active span (first → last record) into calendar
 *      quarters.
 *   2. In each quarter, a weekday counts as scheduled if the stream has a
 *      record on at least SCHEDULE_SHARE of that weekday's dates in the
 *      quarter (and the quarter has at least MIN_WEEKDAY_DATES of them).
 *   3. A scheduled day with no record is a *candidate* missing draw.
 *
 * Why candidates, not "missing": the schedule is an inference, not an
 * official calendar. Holidays with no draw (they show up as recurring
 * month-days), suspensions, and schedule changes part-way through a quarter
 * all produce candidates. They are listed for review; nothing is filled in.
 * A suspension covering most of a quarter makes that quarter's weekdays look
 * unscheduled, so it is under-counted, not over-counted.
 */

export const SCHEDULE_SHARE = 0.5;
export const MIN_WEEKDAY_DATES = 4;

const DAY = 86_400_000;
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (t: number) => new Date(t).toISOString().slice(0, 10);

export type CalendarResult = {
  /** Days the stream is inferred to have been scheduled (with or without a record). */
  scheduledDays: number;
  /** Scheduled days that have a record. */
  scheduledWithRecord: number;
  /** Scheduled days with no record, oldest first. */
  candidates: string[];
  /** Records on days not inferred as scheduled (extra draws, schedule edges). */
  offScheduleRecords: number;
};

export function inferCalendar(datesIn: readonly string[]): CalendarResult {
  const dates = [...new Set(datesIn)].sort();
  const empty: CalendarResult = { scheduledDays: 0, scheduledWithRecord: 0, candidates: [], offScheduleRecords: 0 };
  if (dates.length === 0) return empty;
  const have = new Set(dates);
  const first = toUtc(dates[0]);
  const last = toUtc(dates[dates.length - 1]);

  // quarterKey → weekday → [datesInSpan, datesWithRecord]
  const quarters = new Map<string, number[][]>();
  const qKey = (iso: string) => `${iso.slice(0, 4)}Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3)}`;
  for (let t = first; t <= last; t += DAY) {
    const iso = isoOf(t);
    const q = quarters.get(qKey(iso)) ?? quarters.set(qKey(iso), Array.from({ length: 7 }, () => [0, 0])).get(qKey(iso))!;
    const w = new Date(t).getUTCDay();
    q[w][0]++;
    if (have.has(iso)) q[w][1]++;
  }
  const scheduled = (iso: string, t: number) => {
    const [n, k] = quarters.get(qKey(iso))![new Date(t).getUTCDay()];
    return n >= MIN_WEEKDAY_DATES && k / n >= SCHEDULE_SHARE;
  };

  const out: CalendarResult = { ...empty, candidates: [] };
  for (let t = first; t <= last; t += DAY) {
    const iso = isoOf(t);
    const rec = have.has(iso);
    if (scheduled(iso, t)) {
      out.scheduledDays++;
      if (rec) out.scheduledWithRecord++;
      else out.candidates.push(iso);
    } else if (rec) {
      out.offScheduleRecords++;
    }
  }
  return out;
}

export type CandidateRun = { from: string; to: string; days: number };

/** Consecutive candidates (no scheduled day with a record between them) as runs, longest first. */
export function candidateRuns(candidates: readonly string[], datesWithRecord: readonly string[]): CandidateRun[] {
  const recs = [...new Set(datesWithRecord)].sort();
  const runs: CandidateRun[] = [];
  let i = 0;
  let r = 0;
  while (i < candidates.length) {
    const start = candidates[i];
    let end = start;
    let n = 1;
    while (r < recs.length && recs[r] <= start) r++;
    // extend while the next candidate comes before the next real record
    while (i + 1 < candidates.length && (r >= recs.length || candidates[i + 1] < recs[r])) {
      i++;
      end = candidates[i];
      n++;
    }
    runs.push({ from: start, to: end, days: n });
    i++;
  }
  return runs.sort((a, b) => b.days - a.days || (a.from < b.from ? -1 : 1));
}

/** Month-days (MM-DD) that recur among candidates — usually holidays with no draw. */
export function recurringMonthDays(candidates: readonly string[], minYears = 3): { monthDay: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of candidates) counts.set(c.slice(5), (counts.get(c.slice(5)) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, n]) => n >= minYears)
    .map(([monthDay, count]) => ({ monthDay, count }))
    .sort((a, b) => b.count - a.count || (a.monthDay < b.monthDay ? -1 : 1));
}
