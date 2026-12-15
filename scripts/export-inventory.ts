/**
 * Writes docs/audit/DATA_INVENTORY.csv and docs/audit/SOURCE_MANIFEST.csv from
 * the published datasets (lib/data/quality.json, meta.json) and lib/sources.ts.
 *
 *   npx tsx scripts/export-inventory.ts
 *
 * Every figure is read from data; nothing is typed by hand here.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { SOURCES, sourceFor, limitationFor } from "../lib/sources";

const ROOT = process.cwd();
const OUT = join(ROOT, "docs", "audit");
mkdirSync(OUT, { recursive: true });
const q = JSON.parse(readFileSync(join(ROOT, "lib/data/quality.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(ROOT, "lib/data/meta.json"), "utf8"));

const csv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : String(c))).join(",")).join("\n") + "\n";

const rawFile = (game: string) => {
  if (game === "powerball") return "data/wi/powerball.csv";
  if (game === "megamillions") return "data/wi/megamillions.csv";
  const [st, kind] = game.split("-");
  return `data/${st}/${kind}.csv`;
};
const sha = (p: string) => (existsSync(join(ROOT, p)) ? createHash("sha256").update(readFileSync(join(ROOT, p))).digest("hex").slice(0, 16) : "");

const inv: (string | number)[][] = [[
  "game", "kind", "records", "first_draw", "latest_draw", "age_days", "streams", "stream_records",
  "hard_failures", "conflicting_same_key", "long_gap_runs", "stale", "raw_file", "raw_sha256_16", "source_host", "source_limitation",
]];
for (const g of q.games) {
  const hard = Object.entries(g.checks).filter(([k]) => k !== "conflictingSameKey" && k !== "unlabelledStream").reduce((a, [, v]) => a + (v as number), 0);
  const src = sourceFor(g.game);
  inv.push([
    g.game, g.kind, g.records, g.first, g.last, g.ageDays,
    g.streams.map((s: any) => s.stream).join("|"),
    g.streams.map((s: any) => `${s.stream}:${s.records}`).join("|"),
    hard, g.checks.conflictingSameKey, g.streams.reduce((a: number, s: any) => a + s.longGaps.length, 0),
    meta[g.game]?.stale ? "yes" : "no", rawFile(g.game), sha(rawFile(g.game)), src?.host ?? "", limitationFor(g.game) ?? "",
  ]);
}
writeFileSync(join(OUT, "DATA_INVENTORY.csv"), csv(inv));

const man: (string | number)[][] = [["key", "publisher", "host", "method", "fetch_script", "limitation"]];
for (const s of SOURCES) man.push([s.key, s.publisher, s.host, s.method, s.script, s.limitation ?? ""]);
writeFileSync(join(OUT, "SOURCE_MANIFEST.csv"), csv(man));

console.log(`Wrote ${inv.length - 1} datasets and ${man.length - 1} sources to docs/audit/ (data as of ${q.asOfDateET})`);
