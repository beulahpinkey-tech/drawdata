/**
 * Fetch Powerball draws from the Pennsylvania Lottery's public
 * winning-numbers API (see scripts/pa-api.ts). Powerball is a national
 * game, so every member lottery publishes the same results.
 *
 * data/wi/powerball.csv holds the full history back to the 1992 launch
 * (eras are applied at parse time by lib/ingest/eras.ts). This script adds
 * new draws to it and never rewrites history:
 *
 *   - Each run fetches from 21 days before the newest draw on file up to
 *     today (Eastern).
 *   - New dates are added. A date already on file is kept; if the lottery
 *     now reports different numbers for it, the run warns and leaves the
 *     committed value for a human to check.
 *   - Double Play is a separate game ("powerballdoubleplay") and is never
 *     read here.
 *
 * Until December 2026 this read PastWinningNumbers.ashx?g=12&y=<year>,
 * which the redesigned palottery.pa.gov no longer serves (HTTP 404).
 *
 * CSV format (unchanged, so lib/ingest/parsers.ts reads it as before):
 *
 *   Wisconsin Lottery - Powerball Winning Numbers - Order Drawn,,,,,,
 *   DD-MM-YYYY,w1,w2,w3,w4,w5,pb
 *
 * Run:  npm run fetch:powerball                       # incremental
 *       npm run fetch:powerball -- --from 2026-11-01  # re-check from a date
 */

import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { argDate, isoMinusDays, parsePowerballItems, searchDrawings, todayEastern } from "./pa-api";
import { writeFileAtomic } from "./io";

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, "data", "wi");
mkdirSync(OUT_DIR, { recursive: true });
const OUT_PATH = join(OUT_DIR, "powerball.csv");

const LOOKBACK_DAYS = 21;
const FROM_ARG = argDate(process.argv.slice(2), "--from");

/** Existing rows keyed by ISO date, each kept as its original CSV line. */
function readExisting(path: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(path)) return out;
  for (const raw of readFileSync(path, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    const first = line.split(",")[0]?.trim() ?? "";
    let iso: string;
    let m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(first);
    if (m) iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(first))) iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    else continue;
    // Re-emit with a canonical DD-MM-YYYY date so the file stays uniform.
    const rest = line.substring(line.indexOf(",") + 1);
    if (!out.has(iso)) out.set(iso, `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)},${rest}`);
  }
  return out;
}

/** Order-insensitive fingerprint of a CSV line's five whites + Powerball. */
function fingerprint(line: string): string {
  const cols = line.split(",").slice(1, 7).map((c) => parseInt(c.trim(), 10));
  return `${cols.slice(0, 5).sort((a, b) => a - b).join("-")}+${cols[5]}`;
}

async function main() {
  const existing = readExisting(OUT_PATH);
  const startCount = existing.size;
  const latest = [...existing.keys()].reduce((m, k) => (k > m ? k : m), "");
  const from = FROM_ARG ?? (latest ? isoMinusDays(latest, LOOKBACK_DAYS) : "1992-04-01");
  const to = todayEastern();

  let items;
  try {
    items = await searchDrawings("powerball", from, to);
  } catch (err: any) {
    console.error(`::error::Powerball: API request failed (${err?.message ?? err}). Keeping committed CSV.`);
    process.exit(1);
  }
  const { draws, rejected } = parsePowerballItems(items);
  for (const r of rejected) console.warn(`::warning::Powerball: rejected ${r}`);

  const merged = new Map(existing);
  const seen = new Set<string>();
  let added = 0;
  for (const d of draws) {
    if (seen.has(d.iso)) {
      console.warn(`::warning::Powerball: API lists ${d.iso} more than once; keeping the first`);
      continue;
    }
    seen.add(d.iso);
    const line = `${d.iso.slice(8, 10)}-${d.iso.slice(5, 7)}-${d.iso.slice(0, 4)},${d.whites.join(",")},${d.pb}`;
    const prev = merged.get(d.iso);
    if (prev) {
      if (fingerprint(prev) !== fingerprint(line)) {
        console.warn(
          `::warning::Powerball ${d.iso}: on file ${fingerprint(prev)}, lottery now reports ${fingerprint(line)}. ` +
            `Keeping the committed value; check and correct by hand if the lottery's is right.`,
        );
      }
      continue;
    }
    merged.set(d.iso, line);
    added++;
  }

  if (merged.size < startCount) {
    console.error(`::error::Powerball: merge would shrink ${startCount} → ${merged.size}; not writing.`);
    process.exit(1);
  }
  const keys = [...merged.keys()].sort().reverse(); // newest first
  if (added > 0 || !existsSync(OUT_PATH)) {
    const lines = ["Wisconsin Lottery - Powerball Winning Numbers - Order Drawn,,,,,,", ...keys.map((k) => merged.get(k)!)];
    writeFileAtomic(OUT_PATH, lines.join("\n") + "\n");
  }
  console.log(
    `Powerball: searched ${from} → ${to}, ${draws.length} draws returned, ${added} new; ` +
      `file now ${merged.size.toLocaleString()} draws, ${keys[keys.length - 1]} → ${keys[0]}`,
  );
}

main().catch((err) => {
  console.error("\nFAILED:", err);
  process.exit(1);
});
