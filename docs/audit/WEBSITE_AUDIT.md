# Website audit — external observations verified (2026-12-15)

Repository at `851b7d24` (Dec 14 data) plus this batch's working-tree changes. Production was the Nov 17 deploy plus daily data refreshes. Earlier full audit: [`docs/AUDIT_2026-11.md`](../AUDIT_2026-11.md) (security headers, routes, e2e). That work is not repeated here.

## Externally reported issues

| # | Reported | Verified? | Evidence | Status |
|---|---|---|---|---|
| 1 | More than 330,000 records | **True, but understated.** 356,137 records after removing 9 duplicates. | `lib/data/quality.json` totals | Every total is now computed (`lib/site-stats.ts`) and shown as "more than 350,000". |
| 2 | About 27 datasets across 14 states and 2 national games | **True.** 25 digit games in 14 states, plus Powerball and Mega Millions. | `DATA_INVENTORY.csv` | No change needed. |
| 3 | Homepage section still says five states | **True.** `app/page.tsx` read "Five states, two national games" and described only 5 states. JSON-LD (`app/layout.tsx`) and the About page disclaimer listed the same 5. | grep at `851b7d24` | Fixed. Heading, state list and JSON-LD are generated from data. |
| 4 | Inconsistent "deepest archive" descriptions | **True. Three games each claimed it.** PA Pick 3 ("deepest record on the site", homepage and About), NY Pick 3 ("deepest history on the site", game blurb), MA Pick 4 ("longest-running series"). Actual: MA Pick 4 is oldest overall (1976-04-10); PA Pick 3 is the oldest 3-digit series (1977-03-01). NY (1980) is neither. | `meta.json` earliest dates | Fixed. Claims are computed. A test fails if a hardcoded "deepest" claim returns. |
| 5 | Overview says eight analytical views but shows more | **True.** "Eight views, one story" sat over 10 links (9 for single-stream games). | `app/[game]/page.tsx` | Fixed. The heading counts the list. |
| 6 | Limited coverage for CA, MD, WA, FL | **True.** CA Pick 3: 603 draws (from 2026-02-16); CA Daily 4: 302; MD: 607 each; WA: 358 (from 2025-12-21); FL: 2,157 each (from 2024-01-01). Each upstream serves only a rolling window. | `DATA_INVENTORY.csv`, `lib/sources.ts` | Not fixed. See `MISSING_DATA_SOURCES.md`. Limitations are now shown on `/data`. |
| 7 | Only global refresh information, not per-source freshness | **True.** Only one "Data last updated" timestamp (About page). Per-game staleness surfaced only when a game was stale. | `app/about/page.tsx` | Fixed. New `/data` page lists records, first/latest draw, age in days, integrity failures, source host and known limitation for every dataset. |
| 8 | Formula Lab states a conclusion before experiments run | **True, in five places.** Homepage: "Spoiler: they match." Lab metadata and HonestyNote: "see … that they match." Split-test copy: "Expected behavior … both halves match chance." Example: "Real history will land very close." Worse, the verdict logic used a fixed ±0.5-point band and called anything outside it "noise". | `app/page.tsx`, `app/lab/*` | Fixed. All copy rewritten. The verdict now uses an exact binomial test and a 95% Wilson interval (`lib/stats/binomial.ts`). |

## Related issues found while verifying

- **Powerball era text was wrong.** The homepage said "5/55 in 2002". The era table (`lib/ingest/eras.ts`) has 5/53 from Oct 2002 and 5/55 from Aug 2005. The text is now generated from the era table. "Changed seven times" (About page, game hub) is wrong: 7 eras means 6 changes. Fixed.
- **Lab metadata said "250,000+ records"**, a stale hand-typed figure. Removed.
- **Box payout claim (`/odds`).** "The payout drops by exactly the same factor, so the expected value is unchanged" is not true of published prize tables. Reworded.

## Search Console (export dated 2026-12-05, data through 2026-11-30)

4,188 indexed, 358 not indexed. Impressions grew from about 110/day (Sept) to 774/day. Every sitemap URL returned 200 when checked on 2026-12-01. "Validate fix" for the 15 historic 5xx pages and the per-issue URL exports need the site owner's Search Console account. The Google account in the app's browser pane has no access.
