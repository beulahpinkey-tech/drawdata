# DrawData — Statistical Correctness Audit

- **Scope:** every probability, frequency, gap, baseline and simulation calculation in `lib/analytics/*`, `lib/numbers.ts`, `lib/combos/*`, `lib/ingest/{eras,megamillions-eras,parsers}.ts`, `app/odds`, `app/lab`, `app/patterns`, `app/draw-machine`, and the "expected"/baseline overlays in `app/[game]/*`.
- **Code audited:** commit `851b7d24`. Line numbers refer to that commit. `app/lab/LabView.tsx` was being edited in the working tree while this audit ran (see F-3). Those edits are not reviewed here.
- **Tests:** `tests/stats-audit.test.ts`. Expected values in that file come from closed-form math (BigInt binomials), brute-force enumeration written inside the test, or toy datasets worked out by hand in comments. No expected value is produced by the code under test.
- **Run:** `npx tsx --test tests/stats-audit.test.ts` gives **32 tests: 25 pass, 0 fail, 7 todo**. Each todo is a confirmed defect, kept as a failing assertion and marked `todo`. The full suite (`npm test`) gives 93 tests: 86 pass, 0 fail, 7 todo.

Verification key: **T** = verified by a test in `tests/stats-audit.test.ts`. **R** = verified by reading only (not executed). **T-todo** = the test fails and documents a bug.

---

## 1. Calculation inventory

| # | File:line | What it computes | Verdict | How verified |
|---|---|---|---|---|
| 1 | `lib/analytics/frequency.ts:3` `digitFrequencyByPosition` | Per-position digit counts | correct | T (toy + property) |
| 2 | `frequency.ts:19` `digitFrequencyAcrossPositions` | Digit counts summed over positions | correct | T (toy + property: sum = draws × positions) |
| 3 | `frequency.ts:28` `whiteFrequency` | White-ball counts (out-of-pool values dropped) | correct; drops bad data silently (F-6) | T |
| 4 | `frequency.ts:39` `redFrequency` | Bonus-ball counts, kept separate from whites | correct | T |
| 5 | `frequency.ts:49` `sumDistribution` | Histogram of digit/white sums | correct | T (toy) |
| 6 | `frequency.ts:66` `shapeCounts` | all-diff / double / triple / quad (Pick 4 "double" merges 1-pair and 2-pair) | correct (coarse) | T (toy) |
| 7 | `lib/analytics/gaps.ts:7` `currentGapsPerValue` | Draws since last seen (0 = in latest draw; never seen = N) | correct | T (toy + property) |
| 8 | `gaps.ts:33` `gapDistribution` | Completed gaps as index differences (back-to-back = 1); de-duplicated within a draw | correct; uses a different convention from #7 (F-7) | T (toy + seeded simulation: mean ≈ 1/p) |
| 9 | `components/charts/GapDistribution.tsx:30-32` | Geometric baseline p(1−p)^(g−1), g ≥ 1 | correct, consistent with #8 | T (indirectly: simulated mean matches 1/p) + R |
| 10 | `app/[game]/gaps/GapsView.tsx:21-22,57` | p = 5/pool (white), 1/pool (bonus), 1−0.9^P (digit) | correct | T (digit p via simulation) + R |
| 11 | `lib/analytics/coverage.ts:7,28` | Cumulative unique values; unique values per year | correct | T (toy + property) |
| 12 | `lib/analytics/check.ts:7` `checkDigits` | Straight/box occurrences, sum percentile (share strictly below) | correct | T (toy) |
| 13 | `check.ts:60` `checkPowerball` | 5-white set match, bonus match, sum percentile | correct for the current era. Relies on parser-sorted whites and on the caller filtering to the era | T (toy) + R |
| 14 | `lib/analytics/digits.ts:16` `pairFrequency` + `app/[game]/pairs/PairsView.tsx:32` | Unordered pair co-occurrence; baseline 1 − 2·0.9^P + 0.8^P | correct | T (exhaustive enumeration of 10^P outcomes) |
| 15 | `digits.ts:76-125` `boxTypeBreakdown` | Observed box-type shares vs theory (720/270/10; 5040/4320/270/360/10) | correct. Comments at :72 and :118 are confused but the values are right. Share denominator includes skipped rows (:101) | T (exhaustive enumeration) |
| 16 | `digits.ts:190-191` `carryoverAnalysis.expectedOverlap` | 10·(1−0.9^P)² | correct | T (exact over all 10^P × 10^P pairs) |
| 17 | `digits.ts:262-263` `mirrorCarryover.expectedRate` | Chance that the next draw holds a +5 mirror of some previous digit | **bug** (F-2) | T-todo |
| 18 | `digits.ts:281` `digitalRoot`; `app/[game]/positional/page.tsx:288` "≈ 11.1% per class" | Digital root and its reference share | correct (enumeration gives 11.10%, and 0.10%/0.01% for root 0) | T (hand values) + enumeration done during the audit (not kept as a test) |
| 19 | `digits.ts:301` `numberLookup` | Straight/box lookup | correct | T (toy) |
| 20 | `lib/analytics/formula.ts:236` `straightChance` | mean\|C\| / 10^P | correct (exact, because candidates are de-duplicated and depend only on the previous draw) | T |
| 21 | `formula.ts:242-243` `boxChance` | mean\|C\| × E[#orderings] / 10^P | **bug** for multi-candidate rules (F-1). Correct for one-candidate bijective rules | T (single-candidate case passes) + T-todo (×2) |
| 22 | `formula.ts:272-294` `meanBoxMultiplier` | E[#orderings of a uniform ordered draw] = 5.14 (P3), 17.587 (P4) | value correct; comment at :274 ("≈4.32 / ≈12.04") is wrong | T |
| 23 | `formula.ts:189,206,234` transitions denominator | Rates divide by draws−1 even when rows are skipped | **bug (low)** (F-5) | T-todo |
| 24 | `formula.ts:250-252` split halves | Partition of transitions | correct (no overlap or loss) | T |
| 25 | `lib/numbers.ts:63-64,105` | Expected count = N·5/pool, N/pool, N·P/10; ratio = count/expected | correct; uses the current era only (`basisDraws` :36) | R |
| 26 | `numbers.ts:80,88,123` currentGap | Index of first hit in newest-first order | correct, same convention as #7 | R |
| 27 | `numbers.ts:76,119` rank | Rank by count; ties broken by value (stable sort) | correct; tied counts get different ranks (cosmetic) | R |
| 28 | `lib/combos/universe.ts` | 10,000-combo bijection, zero-padding | correct | T (all 10,000) |
| 29 | `lib/combos/index-build.ts:84-197` | Counts, CSR occurrence lists, drawsSince, mean/median/mode | correct | T (toy + property) |
| 30 | `index-build.ts:217` cross-state sort | Same-date rows ordered by game, not by stream | correct for single state; recency is approximate in All-States mode | R |
| 31 | `lib/combos/engine.ts:243-296` | Deterministic "Generate 5" score (frequency, window, dormancy, positional, repeat penalty) | arithmetic correct; **misleading framing** (W-6) | R (existing `combos.engine.test.ts` covers determinism) |
| 32 | `lib/combos/schedule.ts` | Draw-day cadence | not statistical; not audited beyond reading | R |
| 33 | `lib/ingest/eras.ts:7-63` | PB eras 5/45+1/45 → … → 5/69+1/26 (2015-10-07) | correct and contiguous | T |
| 34 | `lib/ingest/megamillions-eras.ts:7-56` | MM eras → 5/70+1/25 (2017-10-31) → 5/70+1/24 (2025-04-08) | correct for in-dataset eras; probably missing the 1999 Big Game change (F-8) | T (contiguity, boundaries) + R |
| 35 | `eras.ts:72`, `megamillions-eras.ts:64` | Fallback for dates outside every era | **bug (low)**: returns era 0 silently | T-todo |
| 36 | `lib/ingest/parsers.ts:208,264` | Whites sorted, era tagged by date, bonus kept separate | correct | T |
| 37 | `parsers.ts:89,258` | White validation only checks 1..99; no era range check, no duplicate check | **bug (low)** (F-6) | T-todo |
| 38 | `scripts/precompute.ts:155` + `lib/hooks/useGameDraws.ts:11-14` | Ball analytics filtered to the current era | correct; era id is hard-coded a second time in the hook (drift risk) | R |
| 39 | `app/odds/OddsView.tsx:25-57` | N = 1000, 10000, C(69,5)·26, C(70,5)·24; prices $1/$1/$2/$5 | correct | R (constants match the T-verified closed forms) |
| 40 | `OddsView.tsx:39` binomial match table | C(n,c)·0.1^c·0.9^(n−c) | correct | R |
| 41 | `OddsView.tsx:92-112` | ceil(p·N) tickets; 1−(1−T/N)^D; EV = T·pay/N | correct (float `ceil` checked at all 16 threshold/N combinations) | R + node check |
| 42 | `OddsView.tsx:197-216` box odds + "expected value is unchanged" | 6/N, 3/N (P3); 24/N, 12/N (P4) | odds correct; **EV wording wrong** (W-5) | R |
| 43 | `app/draw-machine/DrawMachine.tsx:38-49` | `crypto.getRandomValues` rejection sampling; distinct whites by set rejection | correct and uniform. `Math.random` is used only for the animation (:80-85, :146-147). Not seedable (acceptable for a toy) | R only (functions are not exported) |
| 44 | `app/lab/LabView.tsx` (HEAD) :456-459, :502-506, :652-654 | Verdict: fixed ±0.5-pt band, labels anything else "noise" | **misleading / no statistical test** (F-3) | R |
| 45 | `app/patterns/PatternsView.tsx:105-107` | Verdict: ratio band [0.4, 1.25] = "matches chance"; above = "(noise)" | **misleading / no statistical test** (F-4) | R |
| 46 | `PatternsView.tsx:115-147` composition memory | Mean even count after even-heavy vs odd-heavy draws | arithmetic correct; verdict text pre-decided (W-3) | R |
| 47 | `app/[game]/page.tsx:163-200` ball overview | expWhite = N·5/pool; outcome space C(pool,5)·redPool | correct | R |

No chi-square or other formal hypothesis test exists anywhere in the codebase at HEAD (searched for chi, p-value, z-score and sigma). Every "noise" or "matches chance" statement on the site is a heuristic threshold or fixed text.

---

## 2. Findings (bugs)

### F-1 · HIGH · Formula Lab box-chance baseline is wrong for multi-candidate rules and can exceed 100%
`lib/analytics/formula.ts:242-243`
```ts
const boxChance = (meanCandidates * meanBoxMultiplier(P)) / outcomeSpace;
```
The code assumes every candidate contributes its own disjoint box class. When candidates share a multiset (any `anchor` rule, or stacked variants), their box classes overlap and get counted again. The correct per-transition probability is |⋃_{c∈C} orderings(c)| / 10^P.

**Failing examples (T-todo):**
- Pick 3, anchor P1 (100 candidates). The true box chance is 271/1000 = **27.1%**: the next draw box-matches iff it contains the anchored digit, and 1000 − 9³ = 271. The code gives 100 × 5.14 / 1000 = **51.4%**, so the Lab shows a −24-pt "underperforming chance" box delta for a perfectly fair process.
- Pick 4, anchor P1 (1,000 candidates). The code gives **175.9%**, which is not a probability.

For one-candidate bijective rules (mirror, ±k, reverse, repeat: everything on `/patterns` except "mirror + reverse") the formula is correct in expectation (test passes: 5.14/1000).

**Fix:** compute the exact union per transition.
```ts
const FACT = [1, 1, 2, 6, 24];
function boxClassSize(sortedKey: string): number {
  const m = new Map<string, number>();
  for (const ch of sortedKey) m.set(ch, (m.get(ch) ?? 0) + 1);
  let r = FACT[sortedKey.length];
  for (const c of m.values()) r /= FACT[c];
  return r;
}
// inside the transition loop:
const classes = new Set(cands.map((c) => c.slice().sort().join("")));
let covered = 0;
for (const k of classes) covered += boxClassSize(k);
sumBoxChance += covered / outcomeSpace;
// after the loop: boxChance = sumBoxChance / scoredTransitions
```
The working-tree LabView clamps this with `Math.min(1, result.boxChance)`. That hides the >100% symptom, but the 2× error remains.

### F-2 · MEDIUM · Mirror-carryover chance baseline is biased low by 3–4 points
`lib/analytics/digits.ts:262-263`
```ts
const expectedRate = 1 - Math.pow(1 - pPerDigit, meanDistinctA); // = 1 - 0.9^(P·E[k])
```
This makes two mistakes. It treats "mirror m₁ ∈ B" and "mirror m₂ ∈ B" as independent events, which they are not. It also plugs in the mean distinct count E[k] instead of averaging over k (Jensen's inequality). Given k distinct digits in A, the k mirrors are distinct (the mirror map is a bijection), so the exact rate is

P = Σ_k P(k) · (1 − (1 − k/10)^P)

**Failing example (T-todo, exhaustive over all 10^P × 10^P pairs):**

| | exact | code | error |
|---|---|---|---|
| Pick 3 | 0.60751 | 0.57539 | −3.2 pts |
| Pick 4 | 0.80450 | 0.76527 | −3.9 pts |

With ~20k transitions the standard error is about 0.35 pts. A fair history will therefore show the observed mirror rate roughly 9 SE above "chance". That directly contradicts the claim at `app/[game]/carryover/page.tsx:22-24` that it "will match the chance baseline almost exactly". It also makes a myth look real.

**Fix:** use the empirical distribution of k instead of its mean.
```ts
const kCounts = new Array(P + 1).fill(0); let nA = 0;
for (const d of draws) if (d.digits) { kCounts[new Set(d.digits).size]++; nA++; }
const expectedRate = kCounts.reduce((s, c, k) => s + (c / nA) * (1 - Math.pow(1 - k / 10, P)), 0);
```
For a pure theoretical baseline, use the uniform P(k) instead: Pick 3 gives .72/.27/.01, Pick 4 gives .504/.432/.063/.001.

### F-3 · MEDIUM · Formula Lab verdict is pre-decided and uses no statistical test (HEAD)
`app/lab/LabView.tsx:456-459, 502-506, 652-654` (HEAD)
- `|Δ| < 0.5 pts` gives "no edge". Anything above gives "tiny apparent edge (likely noise)", and anything below gives "underperforming chance (also noise)". The share card (:654) can only ever print "no edge" or "noise". The conclusion is fixed before the experiment runs.
- A fixed 0.5-pt band ignores the baseline and the sample size. For a one-candidate Pick 4 rule (chance 0.01%), a rule hitting 50× chance (0.5%) would still read "no edge". For an anchor rule with chance 10% and n = 500, 0.5 pts is only 0.37 SE.
- `HowToUse` (:307-309): "Real history will land very close to that number" states the result before the user runs the experiment.
- :512-518 calls the first-half/second-half comparison "out-of-sample". Nothing is fitted, so nothing is out of sample. It is a split-half consistency check.

**Fix:** use an exact binomial test (or Poisson for tiny p) with a Wilson CI on n = scored transitions and p₀ = straightChance, and word the result conditionally. *The working tree already replaces the verdict with `compareRate` from `lib/stats/binomial.ts`. That change was not reviewed in this audit.* The HowToUse text and the "out-of-sample" label are still worth fixing.

### F-4 · MEDIUM · Patterns page verdict band is unjustified and asymmetric
`app/patterns/PatternsView.tsx:102-107`
- `0.4 ≤ observed/chance ≤ 1.25` gives "Matches chance". Anything above gives "Above chance (noise)". The comment says ±25% "is indistinguishable from noise at these sample sizes", which is false in both directions:
  - Pick 3, p = 1/1000, n ≈ 20,000: expected 20 hits, SD of the ratio = 1/√20 ≈ 0.22. A fair system falls outside 1.25× about 13% of the time and gets badged "Above chance".
  - Pick 4, p = 1/10,000, n ≈ 15,000: expected 1.5 hits, SD of the ratio ≈ 0.82. Ratios of 0 or 2+ are common, and 0 hits gives ratio 0 < 0.4, badged "Below chance".
- The "Above chance" badge hard-codes "(noise)" without any test.
- The header comment (:10, "Spoiler: they match") presumes the outcome.

**Fix:** a two-sided exact binomial/Poisson p-value per system. Badge "consistent with chance" when p ≥ 0.05, and otherwise show "differs from chance (p = …); check both halves". Apply a multiple-comparison note, since 6 systems × 25 games are tested.

### F-5 · LOW · Backtest denominators include unscored transitions
`formula.ts:189` sets `transitions = draws.length − 1`, but :206 `continue`s past malformed or mismatched rows, and rates and `meanCandidates` still divide by the full count. **Example (T-todo):** 3 draws, the last with no digits, one scored transition that hits → `straightRate = 0.5` instead of 1. **Fix:** count `scored++` inside the loop and divide by it. `subBacktest` (:314) also lacks the `length !== P` guard. Parsers currently guarantee clean rows, so the impact is latent.

### F-6 · LOW · Ball parsers do not validate against the era matrix
`parsers.ts:89,258`: `parseInt1to99` accepts any 1..99. A white 70 under 5/69, or a duplicated white, is accepted (T-todo). `whiteFrequency` (`frequency.ts:33`) then drops the out-of-pool value silently, so a 5-ball draw contributes 4 counts and expected-count math (N·5/pool) is off for that draw. **Fix:** after `eraFor(iso)`, reject rows with `w > era.whitePool`, `special > era.redPool`, or `new Set(whites).size !== 5`, and record a `skippedReasons` entry.

### F-7 · LOW (consistency) · Two gap conventions on one page
"Current gap" (`gaps.ts:7`, `numbers.ts:88`, `index-build.ts:142`) uses 0 = appeared in the latest draw, which is draws *strictly between*. Its stationary mean is (1−p)/p, which is **9** for p = 1/10. The gap-distribution chart (`gaps.ts:48`, `GapDistribution.tsx:30`) uses index difference (1 = back-to-back) with mean 1/p = **10**. Both are internally correct (T: simulated mean 10.0 ± 0.3), but `/[game]/gaps` shows both under "draws since/between" wording. A reader comparing a current gap of 9 against the chart's mean of 10 would be off by one. **Fix:** label the chart "draws from one appearance to the next (1 = consecutive draws)", or shift one convention.

### F-8 · LOW (data) · Era table edge cases
- `eraFor`/`mmEraFor` (`eras.ts:72`, `megamillions-eras.ts:64`) return era 0 for dates outside every era (T-todo). A mis-parsed date (for example DD-MM vs MM-DD; `ddmmyyyyToIso` at `parsers.ts:49` doesn't validate month ≤ 12) would be silently tagged 1992/1996. Return `null` and skip the row instead.
- R, not verified against a primary source: The Big Game reportedly changed from 5/50+1/25 to 5/50+1/36 in January 1999, and that change is absent from `MEGAMILLIONS_ERAS`. The code comment says the data starts in 2010, so no statistic is affected. Only the "changed five times" copy is affected (W-4).

---

## 3. Wording issues (over-claiming or factually off)

| ID | Location | Issue | Suggested fix |
|---|---|---|---|
| W-1 | `app/[game]/carryover/page.tsx:22-24` | "the observed rates here will match the chance baseline almost exactly". This predicts the result, and because of F-2 the mirror rate will *not* match. | "Compare the observed rate to the chance baseline; differences of a few SE are expected." Fix F-2 first. |
| W-2 | `app/[game]/number/[n]/page.tsx:115-116` | "The above/below-expected count here is ordinary sampling noise" is asserted for every number regardless of size. | Show a z or binomial p, or say "is within/outside the range you'd expect by chance (±2 SD = …)". |
| W-3 | `app/patterns/PatternsView.tsx:253-256` | Both branches conclude "noise". When the difference is ≥ 0.15, it still prints "difference is within sampling noise" without checking. | Compute the SE of the difference of means and branch on it. |
| W-4 | `app/[game]/page.tsx:218` | "The matrix changed seven times between 1992 and 2015". The era table has 7 *eras*, which is **6 changes**. (:217 says MM "changed five times", which matches the table but probably misses 1999; see F-8.) | "six times". |
| W-5 | `app/odds/OddsView.tsx:213-216` | "the payout drops by exactly the same factor, so the expected value is unchanged". Typical prize tables pay box below the proportional rate (Pick 3 6-way $80 vs $500/6 = $83.33; Pick 4 24-way $200 vs $208.33). Payouts vary by state and were not verified here. | "the payout drops by about the same factor (often slightly more), so box is never a better bet." |
| W-6 | `lib/combos/engine.ts:243-296`, `components/combinations/DeepMode.tsx:221-226` | "Generate 5" ranks combinations up for historical/window frequency ("hot") and for `dormancy` = time since last hit ("overdue"). The disclaimer is good, but the feature still operationalises exactly the heuristics the site calls myths, and that sits badly with "No predictions". | Rename features neutrally, or replace the ranking with a uniformly random (seeded, reproducible) selection plus descriptive stats. At minimum, state next to the weights that dormancy and frequency have zero predictive value. |
| W-7 | `app/lab/LabView.tsx:307-309, 512-518` (HEAD); `PatternsView.tsx:209` | "Real history will land very close…" (conclusion before the run); "Out-of-sample split test" (nothing is fitted). | See F-3. Call it a "split-half check". |
| W-8 | `PatternsView.tsx:78-85` | "Mirror, then reverse" implies a composition, but the steps are *two separate variants unioned* (mirror(x) ∪ reverse(x)). | Rename to "Mirror OR reverse". |
| W-9 | `OddsView.tsx:340-342` | "at 1-in-10,000 you'll hit it fairly often" (Pick 4). | "you'll hit it occasionally". |
| W-10 | `app/[game]/check/CheckView.tsx:236` | "times {red} was the Powerball" is also shown for Mega Millions. | Use `specialLabel`. |
| W-11 | `lib/analytics/digits.ts:13,72,118`, `formula.ts:274` | Comments are wrong or confused ("ordered pair" for a≤b; "4-way? no, 1-way — wait"; "≈4.32 / ≈12.04", where the actual values are 5.14 / 17.587). | Clean up the comments (no behaviour change). |
| W-12 | `PatternsView.tsx:237-241` | Carryover % is shown with no baseline. Expected P(share ≥1 digit) = 0.6075 (P3) or 0.8045 (P4), the same algebra as F-2. | Show the baseline. |

Wording reviewed and judged acceptable (R): `/[game]/frequency` hot/cold note, `/[game]/gaps` "due" note, `lib/learn.ts` overdue pages, `DeepMode` honesty note, Draw Machine disclaimer, Odds page footer.

---

## 4. Things checked and found correct (highlights)

- **Ordered vs unordered:** Pick games are handled as ordered tuples with replacement (10^P). Box handling uses multisets. Ball whites are unordered without replacement (parser sorts; `checkPowerball` compares sorted sets) with a separate bonus pool (T).
- **Eras:** every ball-game frequency, gap and coverage aggregate is computed on current-era draws only (`precompute.ts:155`, `useGameDraws.ts:41`, `numbers.ts:36`), so pools are never mixed. The expected count uses the current pool (R + T on era tables).
- **Baselines:** box-type theory, pair co-occurrence, carryover overlap, geometric gaps and the digital root all match exact enumeration or simulation (T).
- **Odds:** outcome spaces, binomial match table, tickets-for-p, multi-draw cumulative probability and Pick EV (= $0.50 per $1) are all correct (R). The constants equal the T-verified closed forms.
- **RNG:** the Draw Machine uses CSPRNG with correct modulo-bias rejection. `limit = floor((2³²−1)/m)·m` makes accepted values a multiple of m, so the result is uniform. Sampling distinct whites by rejection into a Set is an unbiased uniform k-subset. There is no Fisher–Yates to check. `Math.random` drives visuals only. The engine is deterministic by design (R).

## 5. Not covered / limitations

- `OddsView`, `DrawMachine`, `PatternsView` and `LabView` keep their math in non-exported component code, so those items are **R only**.
- Real-data validation (for example a chi-square goodness of fit on the shipped history) was not performed. The site has no such test to audit.
- Payout figures (W-5) and the 1999 Big Game era (F-8) come from general knowledge and were not checked against official sources.
- `lib/stats/binomial.ts` and the working-tree LabView changes appeared during this audit and were not reviewed.

---

## Remediation status (2026-12-15, same batch)

| Finding | Status | Change |
|---|---|---|
| F-1 box chance double-counts reordered candidates (could exceed 100%) | **Fixed** | `lib/analytics/formula.ts`: per-transition exact chance = (sum of distinct box-class sizes covered) / 10^P, averaged over scored transitions. The straight chance is computed the same way over distinct candidates. Former todo tests now pass as normal tests. |
| F-2 mirror-carryover baseline (independence + Jensen) | **Fixed** | `lib/analytics/digits.ts`: mean over transitions of 1 − ((10 − k)/10)^P, where k = distinct digits of the previous draw. The fixture in the test was corrected to make every outcome a *previous* draw exactly once, since the baseline is conditional on the previous draw. |
| F-5 denominator includes skipped transitions | **Fixed** | Rates divide by transitions actually scored. |
| Lab verdict: fixed ±0.5-point band | **Fixed** | Exact two-sided binomial test plus 95% Wilson interval (`lib/stats/binomial.ts`, tested in `tests/stats.binomial.test.ts`). The copy states the model assumptions and the multiple-testing caveat. |
| Patterns verdict: fixed ±25% band | **Fixed** | Exact binomial test with a Bonferroni-corrected α = 0.05 / (number of systems shown). The p-value is displayed. |
| "Out-of-sample" label | **Fixed** | Renamed "split-half check" (Lab) and "split halves" (Patterns). Nothing is fitted, so nothing is out of sample. |
| "Mirror, then reverse" | **Fixed** | Renamed "Mirror or reverse", which is what the rule does. |
| Wording: carryover "will match … almost exactly"; number page "ordinary sampling noise"; Lab "Real history will land very close"; Patterns composition branch; Powerball "changed seven times"; box EV "exactly unchanged" | **Fixed** | Reworded to describe, not predict. |
| F-4 / F-6 parser accepts out-of-era balls and duplicate whites; eras fall back to era 0 | **Fixed 2026-12-27** | The parser now rejects balls outside the rules in force, repeated main balls and dates before the first era, and records the reason. Both todo tests pass as normal tests; every draw file is byte-identical after the change. |
| "Generate 5" ranks combinations by historical frequency and "time since last hit" | **Fixed — removed 2026-12-15 (owner decision)**, with the saved-picks grading | This is a frequency/dormancy ranking ("hot"/"overdue" in effect), labelled "not predictions". The directive rules out such rankings. Removing or reframing the feature is a product decision. |
| Gap conventions (current gap mean 9 vs gap chart mean 10) | Open (explain on page) | Both are correct. They need one sentence on the page. |

Test run after remediation: `npm test` gives 99 tests: 97 pass, 0 fail, 2 todo.

---

## Randomness observatory (added 2026-12-23)

Code: `lib/stats/chisq.ts`, `lib/stats/randomness.ts`, `scripts/randomness.ts` → `lib/data/randomness.json` → `/randomness`. It runs on every ingest. Method version `randomness-v1`.

| Test | Applies to | Statistic and null distribution | Validity rule | Notes |
|---|---|---|---|---|
| Digit uniformity | Each position of each digit stream | Pearson X², χ²(9) | Expected count ≥ 5 | Ordered digit games, drawn with replacement across positions |
| Draw-to-draw independence | Each position, consecutive draws of one stream | 10×10 contingency X², χ²(81) | Fitted expected counts ≥ 5 | Pairs more than 3 days apart are skipped (a draw is missing between them) |
| Within-draw independence | Adjacent positions of one draw | 10×10 contingency X², χ²(81) | Same | |
| White-ball frequency | Powerball and Mega Millions, per rule era | Pearson X² against n·5/N; **Monte Carlo null**, 2,000 reps, seeded | Expected count ≥ 5 | Drawn without replacement, so the counts are negatively correlated and X² is not χ²(N−1). Its null mean is N−5 |
| Special-ball frequency | Per rule era | Pearson X², χ²(N−1) | Expected count ≥ 5 | One ball per draw from its own pool |

- **Effect size:** bias-corrected Cohen's w, ŵ = √(max(0, X² − E₀[X²]) / n). The raw √(X²/n) averages about √(df/n) under the null, which is about 0.14 for a 10×10 table at n = 4,000. Reporting the raw value would make noise look like an effect.
- **Power:** for each test, the smallest w detectable with 80% power at α = 0.05, from the noncentral chi-square (λ = n·w²). For the Monte Carlo test this is an approximation that treats the n·5 balls as independent.
- **Multiple testing:** Holm (family-wise error) and Benjamini–Hochberg (false discovery rate) across every test that ran. The page shows the p-value histogram against its uniform expectation.
- **Excluded observations:** every record on a date where one stream has two different results (the NC Pick 3 double draws), and serial pairs that span a gap.
- **Verification** (`tests/stats.chisq.test.ts`):
  - The chi-square tail matches the closed form for even df on a grid of df and x, to a relative error of 1e-9.
  - The six published critical values match to within 1e-8.
  - The noncentral chi-square with df = 1 matches two-sided z-test power.
  - Holm and BH match hand-worked values.
  - Uniformity on fair synthetic data rejects at about the nominal 5% rate (400 seeded trials).
  - Planted biases and dependencies are detected.
  - The Monte Carlo test is reproducible from its seed and calibrated on fair draws.
- **First run (data as of 2026-12-22):** 534 tests, 488 run (46 lacked the sample: CA, MD, WA serial and within-draw tests). 25 had p < 0.05, against 24.4 expected if every null is true. After Holm: 0. After BH: 0. The p-value histogram is roughly flat.
- **Interpretation limits** (also on the page):
  - A non-significant result rules out only deviations larger than the test's detectable effect.
  - A significant result has alternative explanations to rule out first: chance, data errors, and documented changes of machine or procedure.
  - The tests are recomputed on every refresh, so this is monitoring, not a confirmatory study (optional stopping).

### Inferred draw calendars (data quality)

`lib/quality/calendar.ts` treats a weekday as scheduled in a calendar quarter if the stream drew on at least 50% of those weekdays (with at least 4 of them in the quarter). A scheduled day with no record is a *candidate* missing draw. Month-days that recur in 3 or more years are reported separately as likely no-draw holidays.

First run: 408 candidates on 356,634 inferred scheduled days. 217 of them fall on recurring dates, almost all 25 December; 191 are unexplained. Tests are in `tests/calendar.test.ts`: synthetic daily, Mon/Wed/Sat, mid-year schedule-change and holiday schedules.

### Batch 3 (2026-12-27)

- **Independent check:** `research/validation/crosscheck.py` recomputes the site's statistics with SciPy, statsmodels and NumPy: 83 checks, 3,443 values, 0 mismatches.
- **Formula Lab:** the verdict now applies a Bonferroni correction for the number of different rules tried on the visit. Two stale notes that called the box baseline an approximation were corrected; it has been exact per transition since batch 1.
- **Experiments:** `lib/lab/experiments.ts` has seven seeded demonstrations. `tests/lab.experiments.test.ts` checks each against theory over many seeds.
- **Volume VI:** `research/volume-06`. One 95% interval in its simulations missed the true value (9.92% to 9.99% for a true 10%). A repeat on 400 fresh seeds, fixed beforehand, gave 9.99% to 10.02%. Both are reported.
