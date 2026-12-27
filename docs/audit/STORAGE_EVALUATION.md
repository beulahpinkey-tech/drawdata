# Storage and processing — evaluation (2026-12-27)

**Recommendation: keep the current packed JSON files.** They are small enough that a columnar format would add a dependency without a gain visitors could notice.

Measured on the 27 draw files in `lib/data` (Node 24, Windows 11):

| Measure | Value |
|---|---|
| Total size | 7.56 MB raw, 1.73 MB gzip, 0.89 MB Brotli |
| Largest file (`ny-pick4.json`, 25,160 draws) | 503 KB raw |
| Median time to parse it | 2.8 ms over 30 runs |

- **Partitioning:** already one file per game, loaded only when needed.
- **Precomputed statistics:** already in place (`*.agg.json`).
- **Parquet or DuckDB:** not benchmarked. A browser reader for either would probably outweigh the largest compressed dataset. Worth revisiting if a public bulk-data product is approved.
- **Web Workers:** not needed for the experiments; all seven run in about 0.24 s on this computer. A slow phone could take several times longer, but they only run on request.
- **The real bottleneck is graphics, not data:** see PERFORMANCE_BASELINE.md.
