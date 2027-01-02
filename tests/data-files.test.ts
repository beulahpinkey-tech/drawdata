/** Side files of the archive: gap register, public metadata and rights wording. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { decodeDrawFile } from "../lib/draw-codec";
import { DATA_NOTICE, gameDatasetJsonLd, pageDatasetJsonLd } from "../lib/seo/dataset";
import { ALL_GAMES } from "../lib/types";

const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const draws = (g: string) => decodeDrawFile(json(`lib/data/${g}.json`));

test("gap register: every entry is sourced and really has no record", () => {
  for (const r of json("data/gap-register.json")) {
    assert.ok(r.note && r.source && r.checkedOn, `${r.game} ${r.from}`);
    assert.ok(r.from <= r.to);
    const hit = draws(r.game).find((d) => d.stream === r.stream && d.date >= r.from && d.date <= r.to);
    assert.equal(hit, undefined, `${r.game} ${r.stream} ${r.from}: a record exists, remove the entry`);
  }
});

test("public manifest matches the published datasets", () => {
  const m = json("public/research/manifest.json");
  assert.equal(m.datasets.length, ALL_GAMES.length);
  let total = 0;
  for (const d of m.datasets) {
    const n = draws(d.id).length;
    assert.equal(d.records, n, d.id);
    assert.ok(d.source, `${d.id}: no source`);
    total += n;
  }
  assert.equal(m.records, total);
});

test("structured data claims no licence we can't grant", () => {
  const sets = [
    gameDatasetJsonLd("fl-pick3"),
    pageDatasetJsonLd({ game: "wa-pick3", path: "/wa-pick3/results", sliceName: "results", description: "x" }),
  ];
  assert.doesNotMatch(JSON.stringify(sets), /publicdomain|public.domain|creativecommons|CC0|opendatacommons/i);
  // Google asks for `license`; the only one we may name is our own notice.
  for (const s of sets) {
    assert.equal(s.license["@type"], "CreativeWork");
    assert.equal(s.license.url, "https://draw-data.com/research#rights");
    assert.ok(s.license.name.includes(DATA_NOTICE.version));
  }
  const page = readFileSync("app/research/page.tsx", "utf8");
  assert.match(page, /id="rights"/);
  assert.match(page, /DATA_NOTICE\.version/);
});
