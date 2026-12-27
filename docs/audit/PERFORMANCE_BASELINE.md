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

---

## Lighthouse baseline — 2026-12-23

**Conditions:**
- Lighthouse 12.8.2 CLI with Playwright's Chromium (build 1228), headless, on the owner's Windows 11 laptop (Lighthouse benchmarkIndex 1,305–1,729).
- Default mobile profile: emulated Moto G Power, simulated slow 4G and 4× CPU slowdown. One desktop run for comparison.
- **One run per URL, so there is no variance estimate.** Lighthouse's own run-to-run variation is commonly ±5–10 points.
- Production: https://draw-data.com at commit dde57920. Local: `next start` on this batch's build, served from localhost with no CDN or compression.
- These are lab measurements, not field data (CrUX or Cloudflare Web Analytics). INP can't be measured in the lab; TBT is its lab proxy.

| Page | Where | Perf | A11y | Best practices | SEO | LCP | TBT | CLS | FCP | Transfer |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | prod, mobile | 38 | 90 | 79 | 100 | 4.9 s | 4,410 ms | 0.061 | 3.8 s | 6,173 KB |
| `/` | prod, desktop | 52 | – | – | – | 3.2 s | 340 ms | 0.065 | 2.2 s | 6,236 KB |
| `/wi-pick3` | prod, mobile | 43 | 96 | 79 | 100 | 4.9 s | 2,130 ms | 0.010 | 2.8 s | 681 KB |
| `/lab` | prod, mobile | 44 | 89 | 79 | 100 | 4.7 s | 3,730 ms | 0.033 | 2.9 s | 669 KB |
| `/combinations` | prod, mobile | 35 | 97 | 79 | 100 | 6.5 s | 2,250 ms | 0.123 | 2.9 s | 727 KB |
| `/data` | prod, mobile | 41 | 96 | 79 | 100 | 5.5 s | 3,840 ms | 0.038 | 2.8 s | 584 KB |
| `/data` (this batch) | local, mobile | 45 | 96 | 96 | 100 | 5.5 s | 2,840 ms | 0 | 2.6 s | 585 KB |
| `/randomness` (new) | local, mobile | 46 | 96 | 96 | 100 | 5.6 s | 3,110 ms | 0 | 2.4 s | 625 KB |

**Against the directive's targets:** performance ≥ 95, LCP ≤ 2.5 s and INP (TBT) are missed on every page measured. CLS ≤ 0.1 is met everywhere except `/combinations` (0.123). Accessibility ≥ 95 is missed on `/` (90) and `/lab` (89).

### Where the time goes (from the Lighthouse traces)

1. **The 3D ball background runs on every page.** `components/3d/BallfieldBackground.tsx` is mounted site-wide through `BallfieldMount`, using three.js and React Three Fiber: chunk `b536a0f1` (166 KB) plus `6496` (43 KB). On the emulated phone, chunk `6496` alone takes 2.6–3.5 s of main-thread script time. It is the largest single contributor to TBT. The new pages pay this cost too; their own markup is static HTML with no page-specific JS (first-load JS is 97.1 kB, the same as the lightest routes).
2. **Home page hero video:** `public/hero-balls.mp4` is 5.8 MB. It is mounted after `window.load` (by design, so it doesn't affect LCP) and was transferred as about 4.3 MB + 1.2 MB of range requests in the trace. That is about 90% of the home page's 6.2 MB, and it lands on mobile data plans too. Reduced-motion users never load it.
3. **Best practices 79 in production against 96 locally:** the difference is production-only third-party and console items. Not investigated in this batch.

### Fixed in this batch

- **Text contrast:** `--text-tertiary` was 40% opacity cream on near-black, 3.35:1, which fails WCAG AA for small text. It was the cause of 8–64 contrast failures per page. It is now 56%: 5.5:1 on the page background and 5.2:1 on cards.
- **Game switcher accessible name:** it read "Game switcher — current: none" while the button showed "Choose a game" (WCAG 2.5.3 Label in Name, flagged on every page). The name now starts with the visible text.

### Options for the next performance pass (not done; they change the design)

- Mount the 3D background only on wide screens and only on devices without `prefers-reduced-data`, or after `requestIdleCallback`. Or render a static poster on phones.
- Serve the hero video only on wide screens, re-encode it smaller (it is 5.8 MB), or replace it with the poster on `Save-Data` connections.
- Measure again after each change, using the same command and profile, and add rows here; don't overwrite.

## 2026-12-27 — batch 3 (local production build, emulated mobile, Lighthouse 12.8.2)

| Page | Perf | A11y | Best practices | SEO | LCP | TBT | CLS | Transfer |
|---|---|---|---|---|---|---|---|---|
| `/` | 42 | 100 | 96 | 100 | 5.8 s | 5,990 ms | 0.009 | 3,370 KB |
| `/wi-pick3` | 38 | 100 | 96 | 100 | 6.8 s | 11,280 ms | 0.013 | 723 KB |
| `/lab` | not measured | 100 | 96 | 100 | – | – | – | 673 KB |
| `/combinations` | 38 | 100 | 96 | 100 | 6.5 s | 5,290 ms | 0.123 | 713 KB |
| `/data` | 47 | 100 | 96 | 100 | 5.6 s | 2,180 ms | 0.001 | 593 KB |
| `/randomness` | 45 | 100 | 96 | 100 | 5.8 s | 3,600 ms | 0 | 626 KB |
| `/lab/experiments` (new) | 45 | 100 | 96 | 100 | 5.8 s | 3,750 ms | 0 | 604 KB |
| `/research` (new) | 46 | 100 | 96 | 100 | 5.6 s | 6,920 ms | 0 | 614 KB |

- `/lab`: Lighthouse failed twice to record a trace (`NO_NAVSTART`). The first four rows are from a second run, because the first failed the same way.
- One run per page, with other work on the same computer during the second run, so TBT is noisy. It is not evidence of a regression or an improvement.
- **Accessibility is 100 on all eight pages** (live before this batch: `/` 90, `/lab` 89). Fixed: missing names on two Lab controls, a heading level, label misuse, and the decorative footer wordmark, which is now drawn by CSS because it is decoration.
- **The 95+ performance target is missed everywhere.** The cause has not changed: the site-wide 3D background.
