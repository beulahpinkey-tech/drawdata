# Research progress — checkpoint log

Add one entry per execution batch. Use measured results only.

## 2026-12-15 — Batch 1 (Phase Zero + P0)

- **Records:** 356,146 → 356,137 (−9 exact duplicates). No draws added. 18,394 WI records relabelled; digits and dates unchanged.
- **Integrity:** 103 hard failures on the first run → 0. 96 review items open (94 NC conflicting same-date results, 2 PA midday long gaps).
- **Statistical calculations audited:** 25+ (see STATISTICAL_AUDIT.md §1). 3 calculation bugs fixed, 2 verdict methods replaced with exact tests, 9 wording issues fixed.
- **Tests:** `npm test` gives 99 tests: 97 pass, 0 fail, 2 todo (parser-level era validation). End-to-end: see the batch report.
- **Experiments completed:** none. The experiment framework (seeded synthetic datasets, pre-declared hypotheses) is not built yet.
- **Next:** owner decisions (Search Console, HSTS); Generate 5 removed 2026-12-15; dataset-level provenance manifests; CA/MD/FL/WA source search; per-game draw calendars; chi-square and serial-correlation modules with documented nulls and multiple-testing control; Lighthouse baseline.

## 2026-12-23 — Batch 2

- **Fetch repair (pushed earlier today, 152f4c24):** the PA Lottery retired its history endpoint. PA Pick 3, PA Pick 4 and Powerball now use the lottery's new API. Draws added: PA Pick 3 19, PA Pick 4 19, Powerball 4. The new API agreed with all 291 overlapping draws already on file. Scheduled CI runs pass again.
- **Missing-draw detection:** an inferred calendar per stream and quarter. 408 candidate missing draws on 356,634 inferred scheduled days. 217 fall on recurring dates (almost all 25 December); 191 are unexplained and are listed on `/data`. **No draws were added or filled.**
- **Provenance:** every raw file is checksummed on every ingest and diffed row by row against its last committed version. Removed or changed draws raise a CI warning. Baseline recorded for 27 files.
- **Randomness observatory (`/randomness`):** 534 tests defined, 488 run (46 lacked the sample). 25 had p < 0.05, against 24.4 expected under the null. 0 remain after Holm; 0 after Benjamini–Hochberg. Methods and verification are in STATISTICAL_AUDIT.md.
- **Sources:** Florida and Washington official full-history archives were found. Both lotteries' terms restrict redistribution, so the owner must decide before any backfill. No official archive was reachable for California or Maryland. See MISSING_DATA_SOURCES.md.
- **Performance:** first Lighthouse baseline, in PERFORMANCE_BASELINE.md. Mobile performance is 35–46 on every page measured; the main cause is the site-wide 3D background. Accessibility fixes: text contrast token and the game-switcher name.
- **Tests:** see the batch report.
- **Next:** owner decisions (FL/WA terms, 3D background on phones, Search Console exports, HSTS, Bing verification); official per-game calendars; runs test and longer lags; seeded synthetic demonstrations (multiple comparisons, optional stopping).

## 2026-12-27 — Batch 3 (data integrity, ingestion guard, experiments, Volume VI)

- **Records:** 356,782 → 356,825 (+43 Wisconsin draws recovered from the official export). All 356,825 pass two separately written validators; 0 hard failures; 0 exact duplicates.
- **Corrections:** 70, each with evidence in `data/corrections.json`: 43 WI recovered, 25 PA replaced (the file held the promotional Double Draw), 2 Mega Millions replaced (2011-09-23, 2022-05-10).
- **Known open data issues:** 94 NC Pick 3 dates with two unexplained evening results; 19 WI June dates with an unpublished second result; 1 confirmed missing MA draw; one CA Pick 3 row (2026-12-26) that the old fetcher mislabelled Evening, which clears at the next successful CA fetch.
- **Second-source checks:** PA full history, Powerball since 2010, Mega Millions since December 2003, and WI Pick 3 / Pick 4 for selected years. NY Pick 3 / Pick 4 were checked against the source's own digit sums, which is not a second source.
- **Ingestion:** publication guard, atomic writes, timeouts and retries in every wired fetcher. California draws are labelled by draw number.
- **Mathematics:** 83 checks over 3,443 values against SciPy, statsmodels and NumPy: 0 mismatches.
- **Experiments:** seven seeded demonstrations at `/lab/experiments`.
- **Publication:** `research/volume-06`. Not uploaded, no DOI.
- **Fixed on the way:** a hydration error on every page for visitors who ask for reduced motion (already live before this batch); unsupported CC0 / public-domain claims.
