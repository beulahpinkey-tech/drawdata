/**
 * Fetch Pennsylvania Lottery Pick 3 / Pick 4 draws.
 *
 * Source: the PA Lottery's public winning-numbers API (see scripts/pa-api.ts).
 * The committed CSVs in data/pa/ hold the full history back to 1977; this
 * script adds new draws to them. It never rewrites history:
 *
 *   - Each run fetches from 14 days before the newest draw on file up to
 *     today (Eastern), so a missed run or a late-published draw is picked
 *     up next time.
 *   - New (date, stream) keys are added. A key already on file is kept as
 *     it is; if the lottery now reports different digits for it, the run
 *     prints a warning and leaves the committed value for a human to check.
 *   - The file is never written with fewer rows than it started with.
 *
 * Until December 2026 this read PastWinningNumbers.ashx?g=<id>&y=<year>,
 * which the redesigned palottery.pa.gov no longer serves (HTTP 404).
 *
 * Run:  npm run fetch:pa                       # incremental
 *       npm run fetch:pa -- --from 2026-11-01  # re-check from a date
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { argDate, isoMinusDays, parseDigitItems, searchDrawings, todayEastern } from "./pa-api";
import { writeFileAtomic } from "./io";

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, "data", "pa");
mkdirSync(OUT_DIR, { recursive: true });

const LOOKBACK_DAYS = 14;
const args = process.argv.slice(2);
const FROM_ARG = argDate(args, "--from");

const GAMES = [
  { game: "pick3", positions: 3, day: "pick3day", evening: "pick3evening" },
  { game: "pick4", positions: 4, day: "pick4day", evening: "pick4evening" },
] as const;

type Row = { iso: string; ddmmyyyy: string; stream: "Midday" | "Evening"; digits: number[] };

const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`;

function csvFor(rows: Row[], positions: 3 | 4): string {
  // Title row, header row, then DD-MM-YYYY,Stream,d1..
  const cols = positions === 3 ? ",,,," : ",,,,,";
  const lines = [
    `Pennsylvania Lottery - Pick ${positions} Winning Numbers${cols}`,
    `Draw Date${cols}`,
  ];
  for (const r of rows) lines.push(`${r.ddmmyyyy},${r.stream},${r.digits.join(",")}`);
  return lines.join("\n") + "\n";
}

/** The committed CSV as rows; title/header/blank lines are skipped. */
function loadExisting(path: string, positions: 3 | 4): Row[] {
  if (!existsSync(path)) return [];
  const out: Row[] = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const cols = line.split(",");
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec((cols[0] ?? "").trim());
    if (!m) continue;
    const stream: Row["stream"] = (cols[1] ?? "").trim() === "Evening" ? "Evening" : "Midday";
    const digits = cols.slice(2, 2 + positions).map((c) => parseInt(c.trim(), 10));
    if (digits.length !== positions || digits.some((v) => !Number.isInteger(v) || v < 0 || v > 9)) continue;
    out.push({ iso: `${m[3]}-${m[2]}-${m[1]}`, ddmmyyyy: `${m[1]}-${m[2]}-${m[3]}`, stream, digits });
  }
  return out;
}

// Newest first, evening before midday on the same date.
const sortFn = (a: Row, b: Row) => {
  if (a.iso !== b.iso) return a.iso < b.iso ? 1 : -1;
  if (a.stream === b.stream) return 0;
  return a.stream === "Evening" ? -1 : 1;
};

async function main() {
  const to = todayEastern();
  let failed = false;

  for (const g of GAMES) {
    const outPath = join(OUT_DIR, `${g.game}.csv`);
    const existing = loadExisting(outPath, g.positions);
    const latest = existing.reduce((m, r) => (r.iso > m ? r.iso : m), "");
    const from = FROM_ARG ?? (latest ? isoMinusDays(latest, LOOKBACK_DAYS) : "1977-01-01");

    let items;
    try {
      items = await searchDrawings(g.day, from, to);
    } catch (err: any) {
      console.error(`::error::PA ${g.game}: API request failed (${err?.message ?? err}). Keeping committed CSV.`);
      failed = true;
      continue;
    }
    const { draws, rejected } = parseDigitItems(items, g, g.positions);
    for (const r of rejected) console.warn(`::warning::PA ${g.game}: rejected ${r}`);

    const byKey = new Map<string, Row>();
    for (const r of existing) {
      const k = `${r.iso}|${r.stream}`;
      if (!byKey.has(k)) byKey.set(k, r);
    }
    const startCount = byKey.size;
    let added = 0;
    const fetchedKeys = new Set<string>();
    for (const d of draws) {
      const k = `${d.iso}|${d.stream}`;
      if (fetchedKeys.has(k)) {
        console.warn(`::warning::PA ${g.game}: API lists ${k} more than once; keeping the first`);
        continue;
      }
      fetchedKeys.add(k);
      const prev = byKey.get(k);
      if (prev) {
        if (prev.digits.join("") !== d.digits.join("")) {
          console.warn(
            `::warning::PA ${g.game} ${k}: on file ${prev.digits.join("")}, lottery now reports ${d.digits.join("")}. ` +
              `Keeping the committed value; check and correct by hand if the lottery's is right.`,
          );
        }
        continue;
      }
      byKey.set(k, { iso: d.iso, ddmmyyyy: ddmmyyyy(d.iso), stream: d.stream, digits: d.digits });
      added++;
    }

    const merged = [...byKey.values()].sort(sortFn);
    if (merged.length < startCount) {
      console.error(`::error::PA ${g.game}: merge would shrink ${startCount} → ${merged.length}; not writing.`);
      failed = true;
      continue;
    }
    if (added > 0 || !existsSync(outPath)) writeFileAtomic(outPath, csvFor(merged, g.positions));
    console.log(
      `PA ${g.game}: searched ${from} → ${to}, ${draws.length} draws returned, ${added} new; ` +
        `file now ${merged.length.toLocaleString()} draws, ${merged[merged.length - 1]?.iso} → ${merged[0]?.iso}`,
    );
  }

  if (failed) process.exit(1);
}

main().catch((err) => {
  console.error("\nFAILED:", err);
  process.exit(1);
});
