/**
 * Provenance record for every raw source file under data/: checksum, row
 * count, date range, when its content last changed, and what changed.
 *
 *   npm run provenance     (also runs as part of `npm run ingest`)
 *
 * Writes lib/data/provenance.json. On each run, a file whose SHA-256 differs
 * from the last recorded one gets a history entry, diffed row by row against
 * the version in the last commit (git HEAD):
 *
 *   added    — draws that weren't there before (the normal case)
 *   removed  — draws that disappeared
 *   changed  — same date and stream, different numbers
 *
 * Every fetcher is merge-only, so removed or changed rows should never come
 * from a scheduled refresh. They mean a hand edit or a correction, and the run
 * prints a GitHub warning so they're seen. The history is capped per file;
 * the full record is the git log.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const OUT = join(ROOT, "lib", "data", "provenance.json");
const HISTORY_CAP = 30;

type Change = { at: string; sha256: string; rows: number; added: number; removed: number; changed: number; examples: string[]; baseline?: true };
type FileRecord = {
  sha256: string;
  bytes: number;
  rows: number;
  first: string;
  last: string;
  lastChangedAt: string;
  history: Change[];
};
type Provenance = { schema: 1; files: Record<string, FileRecord> };

const DATE = /^(\d{1,2})-(\d{1,2})-(\d{4})$|^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** key (date|stream) → sorted values; rows that aren't draws are skipped. */
export function parseRows(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const line of text.split(/\r?\n/)) {
    const cols = line.split(",").map((c) => c.trim());
    const m = DATE.exec(cols[0] ?? "");
    if (!m) continue;
    const iso = m[3] ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : `${m[4]}-${m[5].padStart(2, "0")}-${m[6].padStart(2, "0")}`;
    const hasStream = cols[1] !== undefined && cols[1] !== "" && !/^\d+$/.test(cols[1]);
    const key = hasStream ? `${iso}|${cols[1]}` : iso;
    const value = cols.slice(hasStream ? 2 : 1).filter((c) => c !== "").map((c) => String(Number(c))).join(" ");
    (out.get(key) ?? out.set(key, []).get(key)!).push(value);
  }
  for (const v of out.values()) v.sort();
  return out;
}

export function diffRows(before: Map<string, string[]>, after: Map<string, string[]>) {
  let added = 0;
  let removed = 0;
  let changed = 0;
  const examples: string[] = [];
  for (const [k, v] of after) {
    const b = before.get(k);
    if (!b) added++;
    else if (b.join(";") !== v.join(";")) {
      changed++;
      if (examples.length < 5) examples.push(`changed ${k}: ${b.join(" / ")} → ${v.join(" / ")}`);
    }
  }
  for (const [k, v] of before) {
    if (!after.has(k)) {
      removed++;
      if (examples.length < 5) examples.push(`removed ${k}: ${v.join(" / ")}`);
    }
  }
  return { added, removed, changed, examples };
}

function committedVersion(path: string): string | null {
  try {
    return execFileSync("git", ["show", `HEAD:${path}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    return null;
  }
}

function csvFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...csvFiles(p));
    else if (e.name.endsWith(".csv")) out.push(p);
  }
  return out.sort();
}

function main() {
  const now = new Date().toISOString();
  const prev: Provenance = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { schema: 1, files: {} };
  const next: Provenance = { schema: 1, files: {} };
  let flagged = 0;

  for (const abs of csvFiles(join(ROOT, "data"))) {
    const path = relative(ROOT, abs).replace(/\\/g, "/");
    // Hash with LF line endings so a Windows checkout and the Linux CI agree.
    const text = readFileSync(abs, "utf8").replace(/\r\n/g, "\n");
    const sha256 = createHash("sha256").update(text).digest("hex");
    const rows = parseRows(text);
    const keys = [...rows.keys()].map((k) => k.slice(0, 10)).sort();
    const count = [...rows.values()].reduce((a, v) => a + v.length, 0);
    const old = prev.files[path];
    const rec: FileRecord = {
      sha256,
      bytes: Buffer.byteLength(text),
      rows: count,
      first: keys[0] ?? "",
      last: keys[keys.length - 1] ?? "",
      lastChangedAt: old?.lastChangedAt ?? now,
      history: old?.history ?? [],
    };
    if (!old) {
      rec.history = [{ at: now, sha256: sha256.slice(0, 16), rows: count, added: 0, removed: 0, changed: 0, examples: [], baseline: true }];
    } else if (old.sha256 !== sha256) {
      const base = committedVersion(path);
      const d = base === null ? { added: count, removed: 0, changed: 0, examples: [] } : diffRows(parseRows(base), rows);
      // Line-ending or header-only rewrites change the hash but no draw: don't log those as changes.
      if (d.added || d.removed || d.changed) {
        rec.lastChangedAt = now;
        rec.history = [{ at: now, sha256: sha256.slice(0, 16), rows: count, ...d }, ...rec.history].slice(0, HISTORY_CAP);
      }
      if (d.removed || d.changed) {
        flagged++;
        console.warn(`::warning::${path}: ${d.removed} draws removed, ${d.changed} changed since the last commit. ${d.examples.join("; ")}`);
      }
    }
    next.files[path] = rec;
  }

  writeFileSync(OUT, JSON.stringify(next, null, 1));
  const n = Object.keys(next.files).length;
  console.log(`Provenance: ${n} raw files recorded${flagged ? `, ${flagged} with removed or changed draws (see warnings)` : ""}.`);
}

if (/provenance\.ts$/.test(process.argv[1] ?? "")) main();
