/**
 * Parsing rules for the Pennsylvania Lottery API (scripts/pa-api.ts).
 * Fixtures mirror the shape the live API returned in December 2026.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isoMinusDays, parseDigitItems, parsePowerballItems, type PaItem } from "../scripts/pa-api";

const item = (alias: string, date: string, mainNumbers: unknown, extra: Record<string, unknown> = {}): PaItem =>
  ({ alias, drawing: { id: 1, date, mainNumbers, ...extra } }) as PaItem;

const P3 = { day: "pick3day", evening: "pick3evening" };

test("pick 3: day → Midday, evening → Evening; Wild Ball ignored; leading zeros kept", () => {
  const { draws, rejected } = parseDigitItems(
    [item("pick3evening", "2026-12-22", [6, 0, 6], { wildBall: 6 }), item("pick3day", "2026-12-22", [0, 1, 9], { wildBall: 3 })],
    P3,
    3,
  );
  assert.deepEqual(rejected, []);
  assert.deepEqual(draws, [
    { iso: "2026-12-22", stream: "Evening", digits: [6, 0, 6] },
    { iso: "2026-12-22", stream: "Midday", digits: [0, 1, 9] },
  ]);
});

test("pick 3: other games in the family response are skipped, not rejected", () => {
  const { draws, rejected } = parseDigitItems([item("pick4day", "2026-12-22", [1, 2, 3, 4])], P3, 3);
  assert.equal(draws.length, 0);
  assert.equal(rejected.length, 0);
});

test("pick 3: malformed items are rejected with a reason", () => {
  const { draws, rejected } = parseDigitItems(
    [
      item("pick3day", "2026-12-22", [1, 2]),
      item("pick3day", "2026-12-22", [1, 2, 10]),
      item("pick3day", "2026-12-22", ["1", 2, 3]),
      item("pick3day", "22/12/2026", [1, 2, 3]),
    ],
    P3,
    3,
  );
  assert.equal(draws.length, 0);
  assert.equal(rejected.length, 4);
});

test("powerball: main game only; whites + bonus; Double Play ignored", () => {
  const { draws, rejected } = parsePowerballItems([
    item("powerball", "2026-12-21", [3, 6, 10, 28, 52], { bonus: 8, multiplier: 10 }),
    item("powerballdoubleplay", "2026-12-21", [1, 2, 3, 4, 5], { bonus: 9 }),
  ]);
  assert.deepEqual(rejected, []);
  assert.deepEqual(draws, [{ iso: "2026-12-21", whites: [3, 6, 10, 28, 52], pb: 8 }]);
});

test("powerball: repeated white ball or missing Powerball is rejected", () => {
  const { draws, rejected } = parsePowerballItems([
    item("powerball", "2026-12-21", [3, 3, 10, 28, 52], { bonus: 8 }),
    item("powerball", "2026-12-21", [3, 6, 10, 28, 52], { bonus: null }),
  ]);
  assert.equal(draws.length, 0);
  assert.equal(rejected.length, 2);
});

test("isoMinusDays crosses month and year boundaries", () => {
  assert.equal(isoMinusDays("2026-01-05", 14), "2025-12-22");
  assert.equal(isoMinusDays("2024-03-01", 1), "2024-02-29");
});
