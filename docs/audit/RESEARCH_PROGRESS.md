# Research progress — checkpoint log

Add one entry per execution batch. Use measured results only.

## 2026-12-15 — Batch 1 (Phase Zero + P0)

- **Records:** 356,146 → 356,137 (−9 exact duplicates). No draws added. 18,394 WI records relabelled; digits and dates unchanged.
- **Integrity:** 103 hard failures on the first run → 0. 96 review items open (94 NC conflicting same-date results, 2 PA midday long gaps).
- **Statistical calculations audited:** 25+ (see STATISTICAL_AUDIT.md §1). 3 calculation bugs fixed, 2 verdict methods replaced with exact tests, 9 wording issues fixed.
- **Tests:** `npm test` gives 99 tests: 97 pass, 0 fail, 2 todo (parser-level era validation). End-to-end: see the batch report.
- **Experiments completed:** none. The experiment framework (seeded synthetic datasets, pre-declared hypotheses) is not built yet.
- **Next:** owner decisions (Search Console, HSTS); Generate 5 removed 2026-12-15; dataset-level provenance manifests; CA/MD/FL/WA source search; per-game draw calendars; chi-square and serial-correlation modules with documented nulls and multiple-testing control; Lighthouse baseline.
