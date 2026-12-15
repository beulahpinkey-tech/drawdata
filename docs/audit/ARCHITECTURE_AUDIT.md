# Architecture audit — 2026-12-15

## As built

```
official sources ──fetch-<state>.ts──▶ data/<state>/<game>.csv   (raw-ish, committed)
                                         │  scripts/precompute.ts
                                         ▼
                      lib/data/<game>.json (compact draws) + <game>.agg.json + meta.json
                                         │  scripts/data-quality.ts (new)
                                         ▼
                      lib/data/quality.json ──▶ /data page, CI gate
                                         │
                      Next.js 14 App Router on Cloudflare Pages (next-on-pages, edge runtime)
```

- **Refresh:** `.github/workflows/pa-refresh.yml` runs twice daily. It runs per-state fetch steps with `continue-on-error`, then ingest, `verify`, the **data-quality gate (new)**, a shrink guard, commit, and a freshness gate.
- **Storage:** CSV in git. About 9.4 MB of generated JSON is bundled into the edge worker (25 MiB Functions limit; see `lib/draw-codec.ts`).

## Assessment against the directive's canonical schema

| Field | Present today? |
|---|---|
| Stable draw ID | No. The implicit key is (game, date, stream). |
| Game ID, jurisdiction | Yes, from the slug |
| Official local draw date | Yes, ISO date (ET or local as published) |
| Draw time, time zone | **No** |
| Draw stream | Yes (morning / midday / evening / night). The WI single-draw era was mislabelled; fixed this batch. |
| Ordered numbers, leading zeros | Yes. Digits are stored as an ordered digit array; the compact form is a digit string ("026"). |
| Bonus numbers | Yes, stored separately |
| Rule era | Ball games only (era tables) |
| Drawing mechanism | No |
| Source ID / URL / retrieval time / checksum | **No** per record. Per-dataset source and limitation are now in `lib/sources.ts`, and file checksums are in `DATA_INVENTORY.csv`. |
| Validation status / correction status / dataset version | Dataset-level validation only (`quality.json`). No correction log, and no version beyond the git commit. |

**Recommendation.** Add provenance at the dataset level first: a per-fetch manifest of source URL, retrieval time, SHA-256 and row count, written by each fetcher and committed with the CSV. That covers most of the schema with little churn. Per-record IDs and provenance can follow once a second source is reconciled.

## Storage format (DuckDB / Parquet)

**Not benchmarked; no migration recommended yet.** The whole archive is about 356k rows. It is precomputed at build time and served as static JSON from the edge, so there is no query-time database to speed up. Parquet would help if a public bulk-download catalogue is added (smaller files, typed columns). Benchmark file size and load time against gzipped CSV before adopting it.

## Duplication and debt (observed)

- Game lists are still hand-maintained in several places: `lib/data/index.ts` (imports, `getAgg` switch, labels, blurbs), `lib/states.ts`, `app/page.tsx` card copy, `scripts/precompute.ts`, and the workflow `git add` list. A single game registry (slug, jurisdiction, digits/balls, streams, schedule, source adapter, validation rules) would remove most of these.
- Twelve fetchers share CSV read/write, merge and dedupe logic, each implemented separately and with different safety guarantees. Only GA and TX abort on disagreement; WI, FL, WA, CA and MD merge-only; NJ and NC overwrite (now with dedupe and guards). A shared merge-and-verify helper would make this uniform.
- `scripts/fetch-il.ts` exists but is not wired into precompute or CI.
- `meta.json` `source` still reads "Wisconsin Lottery + Pennsylvania Lottery + multi-state" (written by precompute). This is outdated, though not shown on pages after this batch.
