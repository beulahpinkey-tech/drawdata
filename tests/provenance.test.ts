/** Row-level diffing behind lib/data/provenance.json (scripts/provenance.ts). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { diffRows, parseRows } from "../scripts/provenance";

const before = `Title,,,,
Draw Date,,,,
22-12-2026,Evening,1,5,0
22-12-2026,Midday,0,0,7
21-12-2026,Evening,3,3,3
`;

test("parses digit rows keyed by date and stream; leading zeros survive as digits", () => {
  const r = parseRows(before);
  assert.equal(r.size, 3);
  assert.deepEqual(r.get("2026-12-22|Midday"), ["0 0 7"]);
});

test("parses ball rows keyed by date only", () => {
  const r = parseRows("Title,,,,,,\n12-12-2026,19,33,51,54,55,25\n09-12-2026,11,19,46,47,60,05,\n");
  assert.deepEqual([...r.keys()], ["2026-12-12", "2026-12-09"]);
  assert.deepEqual(r.get("2026-12-09"), ["11 19 46 47 60 5"]);
});

test("appending draws is 'added' only", () => {
  const after = before.replace("Draw Date,,,,\n", "Draw Date,,,,\n23-12-2026,Midday,4,4,4\n");
  assert.deepEqual(diffRows(parseRows(before), parseRows(after)), { added: 1, removed: 0, changed: 0, examples: [] });
});

test("a corrected draw is 'changed', a dropped one 'removed', with examples", () => {
  const after = before.replace("21-12-2026,Evening,3,3,3\n", "").replace("22-12-2026,Evening,1,5,0", "22-12-2026,Evening,1,5,9");
  const d = diffRows(parseRows(before), parseRows(after));
  assert.equal(d.changed, 1);
  assert.equal(d.removed, 1);
  assert.deepEqual(d.examples, ["changed 2026-12-22|Evening: 1 5 0 → 1 5 9", "removed 2026-12-21|Evening: 3 3 3"]);
});

test("line endings and row order don't count as changes", () => {
  const crlf = before.split("\n").reverse().join("\r\n");
  assert.deepEqual(diffRows(parseRows(before), parseRows(crlf)), { added: 0, removed: 0, changed: 0, examples: [] });
});
