# Performance baseline — 2026-12-15

## What was measured

All figures come from one production build on the owner's Windows 11 machine. Node and Next are from `package-lock.json` (Next 14.2.35). The build used the working tree of this batch, with data through 2026-12-14.

| Metric | Value | How |
|---|---|---|
| `npm run build` wall time | **5 min 24 s** | `time npm run build`. Includes `clean:next`, precompute of 27 datasets, the data-quality report, and `next build`. Single run, so there is no variance estimate. |
| Generated data (`lib/data/`) | 9.43 MB | precompute log |
| Shared first-load JS | 88.2 kB | `next build` route table |
| Middleware bundle | 27.6 kB | same |
| Heaviest routes (first-load JS) | `/[game]/gaps` 239 kB, `/[game]/coverage` 238 kB, `/[game]/check` 237 kB, `/[game]/frequency` 237 kB, `/[game]/streams` 235 kB, `/[game]` 234 kB | same |
| Lightest content routes | `/about`, `/privacy`, `/terms` 88.3 kB; `/[game]/results/*`, `/[game]/number/*`, `/data` 97.1 kB | same |
| `/lab` | 150 kB | same |
| `/combinations` | 149 kB | same |

## Not measured in this batch

Lighthouse scores, LCP, INP, CLS, peak memory, Formula Lab execution time, and mobile field data. **No values are claimed for these.** Targets from the directive (Lighthouse ≥ 95, LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1) remain unverified.

## Observations for the next pass

- About 140 kB of extra first-load JS on the chart-bearing game routes, compared with the static ones, suggests a charting library (`recharts`) is loaded on first paint. Candidates: dynamic import below the fold, or server-rendered SVG for static charts. Measure before and after.
- Build time is dominated by the full rebuild. The data step can be timed separately with `time npm run precompute`.
- Re-run this file's commands after any change and add a dated row. Don't overwrite.
