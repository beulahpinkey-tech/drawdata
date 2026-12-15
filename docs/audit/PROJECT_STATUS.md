# DrawData — project status (2026-12-15)

**Positioning, unchanged:** "Decades of draws. No predictions." A historical data and randomness observatory. No recommendations, no betting functionality.

## State at the start of this batch

- `main` at `851b7d24`: 52 automated data-refresh commits since the last engineering commit (`bef33e33`, 2026-11-17). The worktree was clean.
- 27 datasets: 25 digit games in 14 states, plus Powerball and Mega Millions. 356,146 records; the newest draw is 2026-12-14. No dataset stale.
- November audit work is live (security headers via middleware, per-page metadata, GA recovery, all four TX draws).

## Done in this batch (all verified as described in each document)

| Area | Result | Document |
|---|---|---|
| External audit claims | All 8 checked. 5 of the 8 issues confirmed and fixed (homepage "five states", conflicting "deepest" claims, "Eight views", no per-source freshness, Formula Lab conclusion stated up front); counts and coverage figures (#1, #2) verified against data; CA/MD/WA/FL coverage limit confirmed and still open | WEBSITE_AUDIT.md |
| Hardcoded figures | Replaced with values computed from data (`lib/site-stats.ts`). A test fails if a hardcoded state count, draw total or "deepest" claim returns. | — |
| Data integrity engine | `scripts/data-quality.ts`: duplicates, shape, ranges per rule era, repeated balls, dates, unlabelled streams, long gaps. Runs on every ingest; CI gate before commit; public `/data` page. | DATA_QUALITY_REPORT.md |
| Data corrections | WI: 18,394 draws relabelled Midday → Evening (official schedule: 6:15 PM single draw until 2020-06-14). NJ: 8 exact duplicates removed. NC: 1 exact duplicate removed. Fetchers fixed so these don't recur. | DATA_QUALITY_REPORT.md |
| Statistics | Independent audit of every calculation. Fixed: box-chance double count (Lab showed up to 175.9%), mirror-carryover baseline (about 9 SE off), transition denominator, fixed-band verdicts in Lab (±0.5 pts) and Patterns (±25%). Exact binomial tests and Wilson intervals added. | STATISTICAL_AUDIT.md |
| Inventory | Generated from data: `DATA_INVENTORY.csv` (27 datasets, per-stream counts, checksums) and `SOURCE_MANIFEST.csv` (16 sources) | scripts/export-inventory.ts |
| Baselines | Build time and bundle sizes measured. Web vitals not measured. | PERFORMANCE_BASELINE.md |

## Needs the owner

1. **"Generate 5"** (`/combinations`) ranks combinations by historical frequency and time since last hit. Decide: remove it, or reframe it as an explicitly random sample with no ranking.
2. **Search Console**: click Validate fix on the 5xx issue, and export the URL lists for 404, crawled-not-indexed and duplicates.
3. **Cloudflare HSTS** (zone setting).
4. Approve the source search for CA/MD/FL/WA backfill. This includes reviewing each lottery's terms before any bulk redistribution.

## Not started (directive phases P2–P3)

Randomness observatory (chi-square, runs, autocorrelation, …), probability academy expansion, research directory and notebooks, public API evaluation, Zenodo publication series, game registry refactor, Lighthouse and Core Web Vitals pass. See RESEARCH_GAP_MATRIX.csv for priorities.
