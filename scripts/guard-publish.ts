/**
 * Publication guard. Run after the fetchers and before `npm run ingest`:
 *
 *   npm run guard [-- --allow-backfill] [-- --base <git ref>]
 *
 * Compares every data/<state>/*.csv with the last committed version and
 * rewrites the working file so that committed draws are never lost or
 * silently changed. Rules are in lib/ingest/guard.ts. Side files:
 *
 *   data/corrections.json    (input)  documented corrections with evidence
 *   data/source-review.json  (output) open source disagreements, and
 *                                     revisions accepted from a source
 *
 * A held file is left at the last committed version and the script still
 * exits 0, so one bad source can't block the others; the hold is an error
 * annotation, and the 7-day freshness check fails the run if it persists.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { eraFor } from "../lib/ingest/eras";
import { guardFile, type Correction, type Disagreement, type FileKind, type Revision } from "../lib/ingest/guard";
import { mmEraFor } from "../lib/ingest/megamillions-eras";
import { writeFileAtomic } from "./io";

const ROOT = process.cwd();
const REVIEW = join(ROOT, "data", "source-review.json");
const args = process.argv.slice(2);
const baseRef = args.includes("--base") ? args[args.indexOf("--base") + 1] : "HEAD";
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export function kindOf(file: string): FileKind {
  const pools = (e: { start: string; whitePool: number; redPool: number }, iso: string) =>
    iso < e.start ? null : { white: e.whitePool, special: e.redPool };
  if (file.endsWith("powerball.csv")) return { type: "balls", pad: false, poolsFor: (iso) => pools(eraFor(iso), iso) };
  if (file.endsWith("megamillions.csv")) return { type: "balls", pad: true, poolsFor: (iso) => pools(mmEraFor(iso), iso) };
  return { type: "digits", positions: file.endsWith("pick4.csv") ? 4 : 3 };
}

export type SourceReview = { disagreements: Disagreement[]; revisions: Revision[] };

function main() {
  const corrections: Correction[] = JSON.parse(readFileSync(join(ROOT, "data", "corrections.json"), "utf8"));
  const review: SourceReview = existsSync(REVIEW) ? JSON.parse(readFileSync(REVIEW, "utf8")) : { disagreements: [], revisions: [] };
  const today = new Date().toISOString().slice(0, 10);
  const files = git("ls-tree", "-r", "--name-only", baseRef, "data").split("\n").filter((f) => f.endsWith(".csv"));
  const orphan = corrections.filter((c) => !files.includes(c.file));
  if (orphan.length) throw new Error(`corrections.json names files that are not committed: ${orphan.map((c) => c.file).join(", ")}`);
  let held = 0;

  for (const file of files) {
    const path = join(ROOT, file);
    const baseText = git("show", `${baseRef}:${file}`);
    const onDisk = existsSync(path) ? readFileSync(path, "utf8") : "";
    const r = guardFile({
      file,
      kind: kindOf(file),
      baseText,
      newText: onDisk,
      corrections: corrections.filter((c) => c.file === file),
      today,
      allowBackfill: args.includes("--allow-backfill"),
    });
    if (r.text !== onDisk.replace(/\r\n/g, "\n")) writeFileAtomic(path, r.text);

    if (r.held) {
      held++;
      console.error(`::error file=${file}::Held at the last committed version: ${r.held}`);
    }
    if (r.restored) console.warn(`::warning file=${file}::${r.restored} committed draws were missing from the new file and were put back`);
    for (const x of r.rejected) console.warn(`::warning file=${file}::Rejected "${x.line}": ${x.reason}`);
    for (const d of r.disagreements) {
      if (review.disagreements.some((o) => o.file === d.file && o.date === d.date && o.stream === d.stream && o.source.join() === d.source.join())) continue;
      review.disagreements.push(d);
      console.warn(`::warning file=${file}::${d.date} ${d.stream}: on file ${d.published.join(" / ")}, source now says ${d.source.join(" / ")}. Kept ours; needs review.`);
    }
    for (const v of r.revisions) {
      review.revisions.push(v);
      console.warn(`::warning file=${file}::${v.date} ${v.stream}: source revised ${v.from.join(" / ")} to ${v.to.join(" / ")}; accepted (recent draw)`);
    }
    if (r.added || r.corrected || r.restored || r.held) {
      console.log(`${file}: +${r.added} new, ${r.corrected} corrected, ${r.restored} restored${r.held ? ", HELD" : ""}`);
    }
  }

  const order = <T extends { file: string; date: string; stream: string }>(xs: T[]) =>
    xs.sort((a, b) => `${a.file}|${a.date}|${a.stream}`.localeCompare(`${b.file}|${b.date}|${b.stream}`));
  writeFileAtomic(REVIEW, JSON.stringify({ disagreements: order(review.disagreements), revisions: order(review.revisions) }, null, 1) + "\n");
  console.log(`Guard: ${files.length} files checked against ${baseRef}, ${held} held, ${review.disagreements.length} open disagreements.`);
}

if (process.argv[1]?.endsWith("guard-publish.ts")) main();
