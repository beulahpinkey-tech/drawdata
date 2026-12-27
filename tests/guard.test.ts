/** Publication guard: what a bad or partial source response is allowed to do (nothing). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { applyCorrections, guardFile, parseRaw, strictIso, type Correction, type FileKind } from "../lib/ingest/guard";
import { kindOf } from "../scripts/guard-publish";
import { labelTwiceDaily } from "../scripts/ca-streams";

const P3: FileKind = { type: "digits", positions: 3 };
const HEAD = "Test Lottery - Pick 3,,,,\nDraw Date,,,,\n";
const row = (day: number, digits: string, stream = "Evening", ym = "01-2026") => `${String(day).padStart(2, "0")}-${ym},${stream},${[...digits].join(",")}`;
const file = (...rows: string[]) => HEAD + rows.join("\n") + "\n";
const run = (baseText: string, newText: string, extra: Partial<Parameters<typeof guardFile>[0]> = {}) =>
  guardFile({ file: "data/xx/pick3.csv", kind: P3, baseText, newText, corrections: [], today: "2026-03-01", ...extra });

const BASE = file(row(3, "012"), row(2, "345"), row(1, "678"));

test("nothing changed: the file comes back byte for byte", () => {
  const r = run(BASE, BASE);
  assert.equal(r.text, BASE);
  assert.equal(r.held, null);
});

test("a new draw is added and keeps its leading zeros", () => {
  const r = run(BASE, file(row(4, "007"), row(3, "012"), row(2, "345"), row(1, "678")));
  assert.equal(r.added, 1);
  assert.match(r.text, /04-01-2026,Evening,0,0,7/);
});

test("partial response: missing committed draws are put back", () => {
  const r = run(BASE, file(row(4, "999"), row(3, "012")));
  assert.equal(r.restored, 2);
  assert.equal(r.added, 1);
  assert.equal(parseRaw(r.text, P3).rows.length, 4);
});

test("empty file, HTML error page or renamed columns: held at last known good", () => {
  for (const bad of ["", "<html><body>503</body></html>", file("2026-01-04,Evening,1,2,3")]) {
    const r = run(BASE, bad);
    assert.ok(r.held);
    assert.equal(r.text, BASE);
  }
});

test("an old draw with a different value keeps ours and is listed for review", () => {
  const r = run(BASE, file(row(3, "012"), row(2, "999"), row(1, "678")));
  assert.equal(r.text, BASE);
  assert.deepEqual(r.disagreements.map((d) => [d.date, d.published, d.source]), [["2026-01-02", ["3-4-5"], ["9-9-9"]]]);
});

test("a source revision within 7 days is accepted and logged", () => {
  const r = run(BASE, file(row(3, "013"), row(2, "345"), row(1, "678")), { today: "2026-01-05" });
  assert.match(r.text, /03-01-2026,Evening,0,1,3/);
  assert.equal(r.revisions.length, 1);
  assert.equal(r.disagreements.length, 0);
});

test("many changed values at once means the source changed format: held", () => {
  const days = Array.from({ length: 20 }, (_, i) => i + 1);
  const base = file(...days.map((d) => row(d, "123")).reverse());
  const r = run(base, file(...days.map((d) => row(d, "321")).reverse()));
  assert.ok(r.held);
  assert.equal(r.text, base);
});

test("an implausible flood of new rows is held unless a backfill was asked for", () => {
  const many = Array.from({ length: 250 }, (_, i) => {
    const d = new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10).split("-").reverse().join("-");
    return `${d},Evening,1,2,3`;
  });
  const next = BASE + many.join("\n") + "\n";
  assert.ok(run(BASE, next).held);
  assert.equal(run(BASE, next, { allowBackfill: true }).added, 250);
});

test("malformed new rows are rejected with a reason, good ones still land", () => {
  const r = run(BASE, BASE + ["31-02-2026,Evening,1,2,3", "05-01-2026,Evening,1,2", "06-01-2026,null,1,2,3", "07-01-2026,Evening,1,,3", "02-03-2026,Evening,1,2,3", "08-01-2026,Evening,1,2,3"].join("\n"));
  assert.equal(r.rejected.length, 5);
  assert.equal(r.added, 1);
});

test("two results on one date (promotional double draw) are both preserved", () => {
  const base = file(row(2, "111"), row(2, "222"), row(1, "678"));
  assert.equal(run(base, base).text, base);
  assert.equal(parseRaw(run(base, file(row(2, "111"), row(1, "678"))).text, P3).rows.length, 3);
});

test("ball games: era limits, repeats and padded numbers", () => {
  const kind = kindOf("data/wi/megamillions.csv");
  const head = "MM,,,,,,,\nDraw Date,,,,,,Megaball,Multiplier\n";
  const base = head + "22-12-2026,13,17,20,32,50,20,\n";
  const go = (line: string) => guardFile({ file: "data/wi/megamillions.csv", kind, baseText: base, newText: `${base}${line}\n`, corrections: [], today: "2026-12-27" });
  assert.equal(go("25-12-2026,03,18,30,42,65,06,").added, 1);
  assert.match(go("25-12-2026,03,18,30,42,65,25,").rejected[0].reason, /special ball outside 1-24/);
  assert.match(go("25-12-2026,03,18,30,42,71,06,").rejected[0].reason, /white ball outside 1-70/);
  assert.match(go("25-12-2026,03,03,30,42,65,06,").rejected[0].reason, /repeated/);
  const same = guardFile({ file: "f", kind, baseText: base, newText: head + "22-12-2026,13,17,20,32,50,20,3\n", corrections: [], today: "2026-12-27" });
  assert.match(same.text, /50,20,3\n/, "a multiplier may be filled in later");
});

test("corrections: applied once, survive a source that still serves the error, never applied blindly", () => {
  const c: Correction = { file: "f", date: "2026-01-02", stream: "Evening", action: "replace", from: "3-4-5", to: "3-4-6", reason: "", evidence: [], decidedOn: "" };
  const first = run(BASE, BASE, { corrections: [c] });
  assert.equal(first.corrected, 1);
  const again = run(first.text, BASE, { corrections: [c] });
  assert.equal(again.text, first.text);
  assert.equal(again.disagreements.length, 0);
  assert.throws(() => run(file(row(2, "777")), BASE, { corrections: [c] }), /expects 3-4-5/);
});

test("strictIso rejects impossible dates", () => {
  assert.equal(strictIso("29-02-2024"), "2024-02-29");
  assert.equal(strictIso("29-02-2026"), null);
  assert.equal(strictIso("2026-01-01"), null);
});

test("California: a lone draw on the newest date is midday until the evening draw arrives", () => {
  const full = [{ iso: "2026-12-24", drawNumber: 100 }, { iso: "2026-12-24", drawNumber: 101 }];
  assert.deepEqual(labelTwiceDaily([...full, { iso: "2026-12-25", drawNumber: 102 }]), ["Midday", "Evening", "Midday"]);
  assert.deepEqual(labelTwiceDaily([...full, { iso: "2026-12-25", drawNumber: 103 }]), ["Midday", "Evening", "Evening"]);
  assert.deepEqual(labelTwiceDaily([...full, { iso: "2026-12-26", drawNumber: 104 }])[2], "Midday");
  assert.deepEqual(labelTwiceDaily([...full, { iso: "2026-12-25", drawNumber: 109 }])[2], null, "never guessed");
  assert.deepEqual(labelTwiceDaily([{ iso: "2026-12-25", drawNumber: 102 }]), [null]);
});

// ── The real files ────────────────────────────────────────────────
const corrections: Correction[] = JSON.parse(readFileSync("data/corrections.json", "utf8"));
const files = execFileSync("git", ["ls-files", "data"], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".csv") && existsSync(f));

test("every documented correction has evidence and is in place in the raw files", () => {
  for (const c of corrections) {
    assert.ok(c.evidence.length > 0 && c.reason, `${c.file} ${c.date}: evidence and reason required`);
    const { rows } = parseRaw(readFileSync(c.file, "utf8"), kindOf(c.file));
    assert.equal(applyCorrections(rows, [c], kindOf(c.file)).applied, 0, `${c.file} ${c.date} ${c.stream} → ${c.to} is not applied`);
    if (c.from) assert.ok(!rows.some((r) => r.iso === c.date && r.stream === c.stream && r.value === c.from), `${c.file} ${c.date}: old value still present`);
  }
});

test("the guard leaves every committed file's draws unchanged when nothing new arrived", () => {
  for (const f of files) {
    const text = readFileSync(f, "utf8");
    const kind = kindOf(f);
    const r = guardFile({ file: f, kind, baseText: text, newText: text, corrections: corrections.filter((c) => c.file === f), today: "2099-01-01" });
    assert.equal(r.held, null, f);
    assert.equal(r.added + r.restored + r.corrected + r.disagreements.length, 0, f);
    assert.equal(r.text, text.replace(/\r\n/g, "\n"), f);
  }
});
