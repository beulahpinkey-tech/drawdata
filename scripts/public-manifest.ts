/**
 * Machine-readable research metadata at stable URLs, regenerated on every
 * refresh (part of `npm run ingest`):
 *
 *   /research/manifest.json         every dataset: source, span, count, checksum
 *   /research/data-dictionary.json  field definitions
 *   /research/corrections.json      corrections with evidence
 *   /research/gap-register.json     gaps checked at the source
 *
 * Metadata only: the draw files themselves are not offered for bulk download,
 * because redistribution terms differ by lottery (see /research#rights).
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sourceFor } from "../lib/sources";
import { GAME_LABELS } from "../lib/data";
import type { Game } from "../lib/types";
import { DATA_DICTIONARY } from "../lib/research/dictionary";
import { writeFileAtomic } from "./io";

const ROOT = process.cwd();
const OUT = join(ROOT, "public", "research");
const json = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const write = (name: string, v: unknown) => writeFileAtomic(join(OUT, name), JSON.stringify(v, null, 1) + "\n");

mkdirSync(OUT, { recursive: true });
const quality = json("lib/data/quality.json");
const datasets = quality.games.map((g: { game: Game; records: number; first: string; last: string; streams: { stream: string; records: number; first: string; last: string }[] }) => {
  const s = sourceFor(g.game);
  return {
    id: g.game,
    name: GAME_LABELS[g.game],
    url: `https://draw-data.com/${g.game}`,
    records: g.records,
    first: g.first,
    last: g.last,
    streams: g.streams.map(({ stream, records, first, last }) => ({ stream, records, first, last })),
    source: s && { publisher: s.publisher, host: s.host, method: s.method, limitation: s.limitation ?? null },
    sha256: createHash("sha256").update(readFileSync(join(ROOT, "lib", "data", `${g.game}.json`))).digest("hex"),
  };
});
// Same draws in, same version out: a citation can name the exact data it used.
const version = `${datasets.map((d: { last: string }) => d.last).sort().at(-1)}-${createHash("sha256").update(datasets.map((d: { sha256: string }) => d.sha256).join("")).digest("hex").slice(0, 8)}`;
write("manifest.json", {
  name: "DrawData historical draw archive",
  version,
  checked: quality.asOfDateET,
  records: quality.totals.records,
  rights: "Each lottery publishes its results under its own terms. DrawData grants no licence to the underlying results. See https://draw-data.com/research#rights",
  checksum: "SHA-256 of the normalized dataset file the site serves from",
  datasets,
});
write("data-dictionary.json", DATA_DICTIONARY);
write("corrections.json", json("data/corrections.json"));
write("gap-register.json", json("data/gap-register.json"));
console.log(`Research manifest: ${datasets.length} datasets, version ${version}`);
