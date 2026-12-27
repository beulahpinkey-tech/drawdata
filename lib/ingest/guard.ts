/**
 * Publication guard: decides what a fetch run is allowed to change in a raw
 * draw file. Pure functions only; scripts/guard-publish.ts does the I/O.
 *
 * The baseline is the last committed version of each file (last known good).
 *
 *   1. Documented corrections (data/corrections.json) are applied to the
 *      baseline, so a source that still serves a known error can't revert them.
 *   2. A committed draw is never deleted. Rows missing from the new file are
 *      put back.
 *   3. A committed value is never silently changed. If the source reports
 *      something different for a draw older than REVISION_WINDOW_DAYS, the
 *      committed value stays and the disagreement is listed for review. Inside
 *      the window the source's revision is accepted and logged (lotteries do
 *      correct results in the first days).
 *   4. New rows must be well formed: real date, not in the future, expected
 *      stream, right number of values, values inside the game's matrix.
 *      Anything else is dropped with a reason.
 *   5. If a file as a whole looks wrong (nothing parses, many committed values
 *      changed at once, an implausible number of new rows), the source has
 *      probably changed format: the whole file is held at the baseline.
 */
export const REVISION_WINDOW_DAYS = 7;
export const MAX_CHANGED_ROWS = 10;
export const MAX_NEW_ROWS = 200;

export type FileKind =
  | { type: "digits"; positions: 3 | 4 }
  | { type: "balls"; pad: boolean; poolsFor: (iso: string) => { white: number; special: number } | null };

export type RawRow = { iso: string; stream: string; value: string; line: string };

export type Correction = {
  file: string;
  date: string;
  stream: string;
  action: "replace" | "add";
  from: string | null;
  to: string;
  reason: string;
  evidence: string[];
  decidedOn: string;
};

export type Disagreement = { file: string; date: string; stream: string; published: string[]; source: string[]; firstSeen: string };
export type Revision = { file: string; date: string; stream: string; from: string[]; to: string[]; seen: string };

export type GuardResult = {
  text: string;
  held: string | null;
  added: number;
  restored: number;
  corrected: number;
  disagreements: Disagreement[];
  revisions: Revision[];
  rejected: { line: string; reason: string }[];
};

const DATE = /^(\d{2})-(\d{2})-(\d{4})$/;

/** Real calendar date in DD-MM-YYYY → ISO, else null. */
export function strictIso(s: string): string | null {
  const m = DATE.exec(s.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso ? iso : null;
}

const daysBetween = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
const keyOf = (r: { iso: string; stream: string }) => `${r.iso}|${r.stream}`;

/** Comparable value of a row: digits "0-8-0", or sorted whites + special "3-6-10-28-52+8". */
function valueOf(cols: string[], kind: FileKind): string {
  if (kind.type === "digits") return cols.slice(2, 2 + kind.positions).map((c) => c.trim()).join("-");
  // "03" and "3" are the same ball; anything non-numeric is kept as is so it fails validation.
  const n = (c = "") => (/^\d{1,2}$/.test(c.trim()) ? String(Number(c)) : c.trim());
  const w = cols.slice(1, 6).map(n).sort((a, b) => Number(a) - Number(b));
  return `${w.join("-")}+${n(cols[6])}`;
}

export function parseRaw(text: string, kind: FileKind): { header: string[]; rows: RawRow[] } {
  const header: string[] = [];
  const rows: RawRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const cols = line.split(",");
    const m = DATE.exec(cols[0].trim());
    if (!m) {
      if (rows.length === 0) header.push(line);
      continue;
    }
    rows.push({
      iso: `${m[3]}-${m[2]}-${m[1]}`,
      stream: kind.type === "digits" ? (cols[1] ?? "").trim() : "",
      value: valueOf(cols, kind),
      line,
    });
  }
  return { header, rows };
}

const STREAMS = new Set(["Morning", "Midday", "Evening", "Night"]);

export function rowProblem(r: RawRow, kind: FileKind, today: string): string | null {
  const iso = strictIso(r.line.split(",")[0]);
  if (!iso) return "not a real calendar date";
  if (iso > today) return "date is in the future";
  if (kind.type === "digits") {
    if (!STREAMS.has(r.stream)) return `unknown draw stream "${r.stream}"`;
    const d = r.value.split("-");
    if (d.length !== kind.positions || !d.every((x) => /^\d$/.test(x))) return `expected ${kind.positions} single digits`;
    return null;
  }
  const pools = kind.poolsFor(iso);
  if (!pools) return "no game rules on file for this date";
  const [w, s] = r.value.split("+");
  const whites = w.split("-");
  if (whites.length !== 5 || !whites.every((x) => /^\d{1,2}$/.test(x)) || !/^\d{1,2}$/.test(s)) return "expected 5 numbers and a special ball";
  if (new Set(whites.map(Number)).size !== 5) return "repeated white ball";
  if (whites.some((x) => Number(x) < 1 || Number(x) > pools.white)) return `white ball outside 1-${pools.white}`;
  if (Number(s) < 1 || Number(s) > pools.special) return `special ball outside 1-${pools.special}`;
  return null;
}

function lineFor(date: string, stream: string, value: string, kind: FileKind, like?: string): string {
  const [y, m, d] = date.split("-");
  const day = `${d}-${m}-${y}`;
  if (kind.type === "digits") return [day, stream, ...value.split("-")].join(",");
  const [w, s] = value.split("+");
  const rest = like ? like.split(",").slice(7) : [];
  const p = (x: string) => (kind.pad ? x.padStart(2, "0") : x);
  return [day, ...w.split("-").map(p), p(s), ...rest].join(",");
}

/** Apply documented corrections. Idempotent; throws if one fits neither the old nor the new value. */
export function applyCorrections(rows: RawRow[], corrections: Correction[], kind: FileKind): { rows: RawRow[]; applied: number } {
  const out = rows.slice();
  let applied = 0;
  for (const c of corrections) {
    const at = out.map((r, i) => i).filter((i) => out[i].iso === c.date && out[i].stream === c.stream);
    if (at.some((i) => out[i].value === c.to)) continue; // already in place
    const mk = (like?: string): RawRow => ({ iso: c.date, stream: c.stream, value: c.to, line: lineFor(c.date, c.stream, c.to, kind, like) });
    if (c.action === "add") {
      if (at.length) throw new Error(`${c.file} ${c.date} ${c.stream}: correction adds ${c.to} but the file has ${out[at[0]].value}`);
      out.push(mk());
    } else {
      const i = at.find((j) => out[j].value === c.from);
      if (i === undefined) throw new Error(`${c.file} ${c.date} ${c.stream}: correction expects ${c.from}, file has ${at.map((j) => out[j].value).join(" / ") || "nothing"}`);
      out[i] = mk(out[i].line);
    }
    applied++;
  }
  return { rows: out, applied };
}

const group = (rows: RawRow[]) => {
  const m = new Map<string, RawRow[]>();
  for (const r of rows) (m.get(keyOf(r)) ?? m.set(keyOf(r), []).get(keyOf(r))!).push(r);
  return m;
};
const vals = (rs: RawRow[]) => rs.map((r) => r.value).sort();
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

// Night/evening before midday/morning on the same date, newest date first.
const RANK: Record<string, number> = { Night: 0, Evening: 1, Midday: 2, Morning: 3 };
const render = (header: string[], rows: RawRow[]) =>
  [
    ...header,
    ...rows
      .map((r, i) => [r, i] as const)
      .sort(([a, i], [b, j]) => (a.iso !== b.iso ? (a.iso < b.iso ? 1 : -1) : (RANK[a.stream] ?? 9) - (RANK[b.stream] ?? 9) || i - j))
      .map(([r]) => r.line),
  ].join("\n") + "\n";

export function guardFile(opts: {
  file: string;
  kind: FileKind;
  baseText: string;
  newText: string;
  corrections: Correction[];
  today: string;
  allowBackfill?: boolean;
}): GuardResult {
  const { file, kind, today } = opts;
  const base = parseRaw(opts.baseText, kind);
  const { rows: baseRows, applied } = applyCorrections(base.rows, opts.corrections, kind);
  const fromBase = new Set(base.rows);
  const res: GuardResult = { text: "", held: null, added: 0, restored: 0, corrected: applied, disagreements: [], revisions: [], rejected: [] };
  const hold = (why: string): GuardResult => ({
    ...res,
    held: why,
    text: applied ? render(base.header, baseRows) : opts.baseText,
    added: 0,
    disagreements: [],
    revisions: [],
  });

  const next = parseRaw(opts.newText, kind);
  if (next.rows.length === 0) return hold("no draw rows could be read from the new file");

  const known = new Set(opts.corrections.filter((c) => c.from).map((c) => `${c.date}|${c.stream}|${c.from}`));
  const baseBy = group(baseRows);
  const nextBy = group(next.rows);
  const out: RawRow[] = [];
  let changed = 0;
  let keptOurs = false;

  for (const [key, committed] of baseBy) {
    const got = nextBy.get(key);
    if (!got) {
      res.restored += committed.filter((c) => fromBase.has(c)).length;
      out.push(...committed);
      continue;
    }
    if (same(vals(committed), vals(got))) {
      out.push(...got); // same draw; keep the new line so extra columns (multiplier) can fill in
      continue;
    }
    // The source still serving a value we have already corrected is expected.
    const unexplained = got.filter((g) => !committed.some((c) => c.value === g.value) && !known.has(`${key}|${g.value}`));
    if (unexplained.length === 0) {
      keptOurs = true;
      out.push(...committed);
      continue;
    }
    changed++;
    const { iso: date, stream } = committed[0];
    const valid = got.every((g) => rowProblem(g, kind, today) === null);
    if (valid && daysBetween(date, today) <= REVISION_WINDOW_DAYS && got.length >= committed.length) {
      res.revisions.push({ file, date, stream, from: vals(committed), to: vals(got), seen: today });
      out.push(...got);
    } else {
      res.disagreements.push({ file, date, stream, published: vals(committed), source: vals(got), firstSeen: today });
      out.push(...committed);
    }
  }

  for (const [key, got] of nextBy) {
    if (baseBy.has(key)) continue;
    const seen = new Set<string>();
    for (const r of got) {
      const why = rowProblem(r, kind, today) ?? (seen.has(r.value) ? "exact duplicate row" : null);
      if (why) {
        res.rejected.push({ line: r.line, reason: why });
        continue;
      }
      seen.add(r.value);
      out.push(r);
      res.added++;
    }
  }

  if (changed > MAX_CHANGED_ROWS) return hold(`${changed} committed draws came back with different values (limit ${MAX_CHANGED_ROWS})`);
  if (res.added > MAX_NEW_ROWS && !opts.allowBackfill) return hold(`${res.added} new draws in one run (limit ${MAX_NEW_ROWS}; use --allow-backfill for a reviewed backfill)`);
  if (res.rejected.length > MAX_CHANGED_ROWS) return hold(`${res.rejected.length} malformed new rows, e.g. "${res.rejected[0].line}": ${res.rejected[0].reason}`);

  // Nothing to repair: keep the fetcher's own file, including its row order.
  const untouched = !keptOurs && !applied && !res.restored && !res.disagreements.length && !res.rejected.length && next.rows.length === out.length;
  res.text = untouched ? opts.newText.replace(/\r\n/g, "\n") : render(base.header, out);
  return res;
}
