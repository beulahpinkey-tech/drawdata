/** Volume VI: the committed paper is exactly what its code and results produce. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { paper } from "../research/volume-06/paper";

const DIR = "research/volume-06/";
const text = (f: string) => readFileSync(DIR + f, "utf8").replace(/\r\n/g, "\n");

test("PAPER.md is generated from results.json, with no hand edits", () => {
  assert.equal(text("PAPER.md"), paper(JSON.parse(text("results.json"))));
});

test("every checksum matches", () => {
  for (const line of text("SHA256SUMS").trim().split("\n")) {
    const [sum, file] = line.split("  ");
    assert.equal(createHash("sha256").update(text(file)).digest("hex"), sum, file);
  }
});
