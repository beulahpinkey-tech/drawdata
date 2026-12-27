/**
 * Client for the Pennsylvania Lottery's public winning-numbers API, used
 * by fetch-pa.ts (Pick 3 / Pick 4) and fetch-powerball.ts.
 *
 * The lottery's redesigned site (December 2026) loads results from
 *
 *   https://www.palottery.pa.gov/api/v1/lottery/games/<alias>/drawings/search
 *     ?from=YYYY-MM-DD&to=YYYY-MM-DD&page=N&pageSize=100
 *
 * and the old PastWinningNumbers.ashx endpoint now returns 404. Notes from
 * probing the new one:
 *   - pageSize is capped at 100; `pageCount` says how many pages to read.
 *   - Searching one alias returns its whole family: "pick3day" also returns
 *     "pick3evening" items. Callers must filter by `alias`.
 *   - `drawing.date` is the local (Eastern) draw date, YYYY-MM-DD.
 *   - Pick 3 / Pick 4 items carry a separate `wildBall`; it is not part of
 *     the draw and is ignored here.
 *   - `doubleDraw: true` marks a promotional second drawing (2011-2013); only
 *     the regular drawing belongs in the archive.
 *   - Powerball: `mainNumbers` = five white balls, `bonus` = Powerball.
 *     Double Play is a separate alias ("powerballdoubleplay").
 *
 * Responses are untrusted input: every item is shape-checked and anything
 * malformed is dropped with a reason, never coerced.
 */
import { fetchWithTimeout } from "./io";


export const PA_API = "https://www.palottery.pa.gov/api/v1/lottery/games";
const PAGE_SIZE = 100;
const MAX_PAGES = 200; // hard stop: 20,000 items per call is far beyond any real window
const UA = "DrawData/1.0 (historical lottery data research; +https://draw-data.com)";

export type PaItem = {
  alias: string;
  drawing: {
    id?: number;
    date: string;
    mainNumbers: unknown;
    bonus?: unknown;
    doubleDraw?: unknown;
  };
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string): Promise<any> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetchWithTimeout(url, { headers: { "user-agent": UA, accept: "application/json" } });
      if (res.status === 404) throw Object.assign(new Error(`HTTP 404 for ${url}`), { fatal: true });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const type = res.headers.get("content-type") ?? "";
      if (!type.includes("json")) throw new Error(`expected JSON, got ${type || "no content-type"}`);
      return await res.json();
    } catch (err: any) {
      lastErr = err;
      if (err?.fatal || attempt === 4) break;
      await sleep(500 * 2 ** (attempt - 1)); // 0.5s, 1s, 2s
    }
  }
  throw lastErr;
}

/** Every item for `alias`'s game family between two dates (inclusive). */
export async function searchDrawings(alias: string, from: string, to: string): Promise<PaItem[]> {
  const out: PaItem[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const qs = new URLSearchParams({ from, to, page: String(page), pageSize: String(PAGE_SIZE) });
    const body = await getJson(`${PA_API}/${encodeURIComponent(alias)}/drawings/search?${qs}`);
    if (!body || !Array.isArray(body.items) || typeof body.pageCount !== "number") {
      throw new Error(`unexpected response shape for ${alias} page ${page}`);
    }
    out.push(...body.items);
    if (page >= body.pageCount) return out;
    await sleep(250); // be polite to a public endpoint
  }
  throw new Error(`more than ${MAX_PAGES} pages for ${alias} ${from}..${to}; refusing to continue`);
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

export type DigitDraw = { iso: string; stream: "Midday" | "Evening"; digits: number[] };

/** Pick 3 / Pick 4 items → draws. Day → Midday, Evening → Evening. */
export function parseDigitItems(
  items: PaItem[],
  aliases: { day: string; evening: string },
  positions: 3 | 4,
): { draws: DigitDraw[]; rejected: string[] } {
  const draws: DigitDraw[] = [];
  const rejected: string[] = [];
  for (const it of items) {
    const stream = it?.alias === aliases.day ? "Midday" : it?.alias === aliases.evening ? "Evening" : null;
    if (!stream) continue; // another game in the family response
    const d = it.drawing;
    // Promotional second drawing for the same date and stream (2011-2013).
    if (d?.doubleDraw === true) continue;
    const nums = d?.mainNumbers;
    if (!d || typeof d.date !== "string" || !ISO.test(d.date)) {
      rejected.push(`${it.alias}: bad date ${JSON.stringify(d?.date)}`);
    } else if (!Array.isArray(nums) || nums.length !== positions || !nums.every((n) => isInt(n) && n >= 0 && n <= 9)) {
      rejected.push(`${it.alias} ${d.date}: bad numbers ${JSON.stringify(nums)}`);
    } else {
      draws.push({ iso: d.date, stream, digits: nums as number[] });
    }
  }
  return { draws, rejected };
}

export type BallDraw = { iso: string; whites: number[]; pb: number };

/** Powerball items → draws (main game only; Double Play is another alias). */
export function parsePowerballItems(items: PaItem[]): { draws: BallDraw[]; rejected: string[] } {
  const draws: BallDraw[] = [];
  const rejected: string[] = [];
  for (const it of items) {
    if (it?.alias !== "powerball") continue;
    const d = it.drawing;
    const nums = d?.mainNumbers;
    if (!d || typeof d.date !== "string" || !ISO.test(d.date)) {
      rejected.push(`powerball: bad date ${JSON.stringify(d?.date)}`);
    } else if (
      !Array.isArray(nums) ||
      nums.length !== 5 ||
      !nums.every((n) => isInt(n) && n >= 1 && n <= 99) ||
      new Set(nums).size !== 5 ||
      !isInt(d.bonus) ||
      (d.bonus as number) < 1 ||
      (d.bonus as number) > 99
    ) {
      rejected.push(`powerball ${d.date}: bad numbers ${JSON.stringify(nums)} + ${JSON.stringify(d.bonus)}`);
    } else {
      draws.push({ iso: d.date, whites: nums as number[], pb: d.bonus as number });
    }
  }
  return { draws, rejected };
}

/** YYYY-MM-DD `days` before `iso`. */
export function isoMinusDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Today's date in US Eastern time (the lottery's own calendar). */
export function todayEastern(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

/** `--from YYYY-MM-DD` if given and valid, else undefined. */
export function argDate(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  const v = i === -1 ? undefined : args[i + 1];
  if (v === undefined) return undefined;
  if (!ISO.test(v)) throw new Error(`${flag} expects YYYY-MM-DD, got ${v}`);
  return v;
}
