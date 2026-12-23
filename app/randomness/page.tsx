import Link from "next/link";
import type { Metadata } from "next";
import report from "@/lib/data/randomness.json";
import { GAME_LABELS } from "@/lib/data";
import type { Game } from "@/lib/types";
import { HonestyNote } from "@/components/HonestyNote";

export const metadata: Metadata = {
  title: "Randomness Observatory — Statistical Tests of Every Draw History",
  description:
    "Chi-square uniformity and independence tests, Monte Carlo ball-frequency tests, effect sizes, power and multiple-testing corrections across every DrawData dataset — with the methods, assumptions and limits stated.",
  alternates: { canonical: "https://draw-data.com/randomness" },
};

type R = typeof report;
type T = R["tests"][number];

const fmt = (n: number) => n.toLocaleString("en-US");
const fmtP = (p: number | null | undefined) =>
  p == null ? "—" : p < 0.0001 ? "< 0.0001" : p >= 0.9995 ? "1.000" : p.toFixed(p < 0.01 ? 4 : 3);
const fmtNum = (v: number | null | undefined, d = 1) => (v == null ? "—" : v.toFixed(d));

const FAMILY_LABEL: Record<string, string> = {
  uniformity: "Digit uniformity",
  serial: "Draw-to-draw independence",
  "within-draw": "Within-draw independence",
  "white-balls": "White-ball frequency",
  "special-ball": "Special-ball frequency",
};

const METHODS: {
  key: string;
  name: string;
  definition: string;
  h0: string;
  h1: string;
  statistic: string;
  assumptions: string;
  sample: string;
  limits: string;
}[] = [
  {
    key: "uniformity",
    name: "Digit uniformity (chi-square goodness of fit)",
    definition: "Counts how often each digit 0–9 appeared at one position of one draw stream and compares the counts with n/10 each.",
    h0: "Each digit has probability 1/10 at that position.",
    h1: "At least one digit is more or less likely than 1/10.",
    statistic: "Pearson X² = Σ (observed − expected)² / expected, compared with χ² on 9 degrees of freedom.",
    assumptions: "Draws are independent with the same probabilities throughout the period (one machine, one procedure).",
    sample: "Run only when every expected count is at least 5 (n ≥ 50).",
    limits: "Detects unequal digit frequencies only. A stream whose frequencies are perfect but whose order is patterned passes this test.",
  },
  {
    key: "serial",
    name: "Draw-to-draw independence (chi-square test of independence)",
    definition:
      "Cross-tabulates the digit at a position in one draw against the digit at the same position in the next draw of the same stream (a 10 × 10 table). Pairs more than three days apart are skipped, since a draw is missing between them.",
    h0: "The next draw's digit does not depend on the previous draw's digit.",
    h1: "Some digit-to-digit transitions are more or less common than independence predicts.",
    statistic: "Pearson X² on the 10 × 10 table, χ² on 81 degrees of freedom.",
    assumptions: "Draws within a stream are in the correct order; categories are treated as labels (no assumption that 9 is 'bigger' than 1).",
    sample: "Every fitted expected count at least 5 — about 500 pairs.",
    limits: "Looks one draw back only, and only at the same position. Longer-range or cross-position dependence is not tested here.",
  },
  {
    key: "within-draw",
    name: "Within-draw independence (chi-square test of independence)",
    definition: "Cross-tabulates neighbouring positions of the same draw (position 1 × position 2, and so on).",
    h0: "The digit at one position says nothing about the digit at the next.",
    h1: "Neighbouring positions are associated.",
    statistic: "Pearson X² on the 10 × 10 table, χ² on 81 degrees of freedom.",
    assumptions: "Each position comes from its own machine or ball set, drawn independently.",
    sample: "Every fitted expected count at least 5 — about 500 draws.",
    limits: "Adjacent positions only.",
  },
  {
    key: "white-balls",
    name: "White-ball frequency (Monte Carlo test)",
    definition:
      "Counts each white ball within one rule era (the pool size changed several times) and compares with n·5/N. Five different balls are drawn each time, so the counts are not independent and X² does not follow the usual chi-square curve; instead 2,000 fair histories of the same length are simulated and the observed X² is ranked among them.",
    h0: "Every draw is a uniformly random set of 5 different balls from the era's pool.",
    h1: "Some balls are drawn more or less often than that.",
    statistic: "Pearson X²; p = (1 + simulated X² at least as large) / 2,001.",
    assumptions: "Era boundaries are correct; the simulation's random generator (seeded, published below) is adequate for this purpose.",
    sample: "Expected count per ball at least 5.",
    limits: "The smallest possible p-value is 1/2,001 ≈ 0.0005, and p carries Monte Carlo error of about ±√(p(1−p)/2000).",
  },
  {
    key: "special-ball",
    name: "Special-ball frequency (chi-square goodness of fit)",
    definition: "Counts the Powerball or Mega Ball within one rule era and compares with n/N each.",
    h0: "Each special ball has probability 1/N in that era.",
    h1: "Some special balls are more or less likely.",
    statistic: "Pearson X², χ² on N − 1 degrees of freedom.",
    assumptions: "One special ball per draw, drawn independently from its own pool.",
    sample: "Expected count per ball at least 5.",
    limits: "Some eras are short; their tests can only detect large deviations (see the detectable-effect column).",
  },
];

export default function RandomnessPage() {
  const r = report as R;
  const s = r.summary;
  const maxBin = Math.max(...s.pHistogram, s.run / 10);
  const byGame = new Map<string, T[]>();
  for (const t of r.tests) (byGame.get(t.game) ?? byGame.set(t.game, []).get(t.game)!).push(t);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-12">
      <header>
        <div className="t-data-label">Randomness observatory</div>
        <h1 className="mt-2 t-h1">Do the draws look like chance?</h1>
        <p className="mt-4 text-fg-secondary leading-body max-w-3xl">
          {fmt(s.run)} statistical tests across every draw history on the site, recomputed after each data refresh.
          Each test asks one narrow question, states what it assumes, and reports how large a deviation it could have
          found. None of it says anything about future draws.
        </p>
      </header>

      <section aria-labelledby="summary" className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <h2 id="summary" className="sr-only">Summary</h2>
        <Stat label="Tests run" value={fmt(s.run)} note={`${s.insufficient} not run: sample too small`} />
        <Stat label="p below 0.05" value={fmt(s.rawBelowAlpha)} note={`≈ ${s.expectedBelowAlphaIfAllNull.toFixed(1)} expected by chance alone`} />
        <Stat label="After Holm correction" value={fmt(s.holmBelowAlpha)} note="family-wise error ≤ 5%" />
        <Stat label="After Benjamini–Hochberg" value={fmt(s.bhBelowAlpha)} note="false discovery rate ≤ 5%" />
      </section>

      <section aria-labelledby="pvalues">
        <h2 id="pvalues" className="t-h2">Why some &ldquo;significant&rdquo; results are expected</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl leading-body">
          When there is nothing to find, p-values are spread evenly between 0 and 1, so about 1 test in 20 lands below
          0.05 by chance. Run {fmt(s.run)} tests on perfectly fair draws and you should expect around{" "}
          {s.expectedBelowAlphaIfAllNull.toFixed(0)} such results. Here there are {s.rawBelowAlpha}. Corrections for
          running many tests at once (Holm, Benjamini–Hochberg) account for this. The chart shows how the{" "}
          {fmt(s.run)} p-values are spread; the dashed line is what perfectly even spreading would look like.
        </p>
        <figure className="mt-5">
          <div className="relative flex items-end gap-1.5 h-44 border-b border-hairline" aria-hidden>
            <div
              className="absolute left-0 right-0 border-t border-dashed border-fg-tertiary"
              style={{ bottom: `${((s.run / 10) / maxBin) * 100}%` }}
            />
            {s.pHistogram.map((c, i) => (
              <div key={i} className="flex-1 bg-cool opacity-70 rounded-t-sm" style={{ height: `${(c / maxBin) * 100}%` }} />
            ))}
          </div>
          <div className="mt-1 flex gap-1.5 text-[10px] font-mono text-fg-tertiary" aria-hidden>
            {s.pHistogram.map((_, i) => (
              <div key={i} className="flex-1 text-center">{(i / 10).toFixed(1)}–{((i + 1) / 10).toFixed(1)}</div>
            ))}
          </div>
          <figcaption className="mt-2 text-[12px] text-fg-tertiary">
            Number of tests by p-value range. Expected count per range if every null hypothesis is true:{" "}
            {(s.run / 10).toFixed(1)}.
          </figcaption>
          <table className="sr-only">
            <caption>Number of tests by p-value range</caption>
            <thead><tr><th scope="col">p-value range</th><th scope="col">Tests</th><th scope="col">Expected if all nulls true</th></tr></thead>
            <tbody>
              {s.pHistogram.map((c, i) => (
                <tr key={i}><td>{(i / 10).toFixed(1)} to {((i + 1) / 10).toFixed(1)}</td><td>{c}</td><td>{(s.run / 10).toFixed(1)}</td></tr>
              ))}
            </tbody>
          </table>
        </figure>
      </section>

      <section aria-labelledby="methods">
        <h2 id="methods" className="t-h2">Methods</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl leading-body">
          Every test reports an <strong>effect size</strong> ŵ (Cohen&rsquo;s w, corrected for the upward bias it has
          when there is no effect; 0.1 is conventionally &ldquo;small&rdquo;) and the <strong>smallest detectable
          effect</strong>: the w this sample would detect 80% of the time at the 5% level. A test that finds nothing
          has only ruled out deviations larger than that.
        </p>
        <div className="mt-4 grid md:grid-cols-2 gap-4">
          {METHODS.map((m) => (
            <div key={m.key} className="panel-inner p-4 text-small leading-body">
              <h3 className="text-fg-primary">{m.name}</h3>
              <p className="mt-1 text-fg-secondary">{m.definition}</p>
              <dl className="mt-2 space-y-1 text-fg-secondary">
                <Def term="Null hypothesis">{m.h0}</Def>
                <Def term="Alternative">{m.h1}</Def>
                <Def term="Statistic">{m.statistic}</Def>
                <Def term="Assumes">{m.assumptions}</Def>
                <Def term="Sample size">{m.sample}</Def>
                <Def term="Limits">{m.limits}</Def>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="results">
        <h2 id="results" className="t-h2">Results by dataset</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl leading-body">
          &ldquo;Adjusted p&rdquo; is Benjamini–Hochberg across all {fmt(s.run)} tests. Excluded observations are dates
          with two different results for one draw (both dropped) and, for draw-to-draw tests, pairs with a gap between
          them. &ldquo;MC&rdquo; marks a Monte Carlo p-value. Data coverage and gaps for each dataset are on the{" "}
          <Link href="/data" className="underline">data quality page</Link>.
        </p>
        <div className="mt-4 space-y-3">
          {[...byGame.entries()].map(([game, tests]) => {
            const lowest = Math.min(...tests.map((t) => t.pBH ?? 1));
            return (
              <details key={game} className="panel-inner p-4">
                <summary className="cursor-pointer flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-fg-primary">{GAME_LABELS[game as Game]}</span>
                  <span className="text-[12px] text-fg-tertiary font-mono">
                    {tests.filter((t) => t.p !== null).length} tests · smallest adjusted p {fmtP(lowest)}
                  </span>
                </summary>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-[12px] tabular-nums [&_td]:py-1.5 [&_td]:px-2 [&_td:nth-child(n+4)]:text-right [&_td:first-child]:pl-0">
                    <caption className="sr-only">Randomness test results for {GAME_LABELS[game as Game]}</caption>
                    <thead className="text-fg-tertiary text-left font-mono text-[10px] uppercase tracking-[0.1em]">
                      <tr className="border-b border-hairline">
                        <th scope="col" className="py-1.5 pr-2 font-normal">Stream / era</th>
                        <th scope="col" className="py-1.5 px-2 font-normal">Test</th>
                        <th scope="col" className="py-1.5 px-2 font-normal">Dates</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">n</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">Excl.</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">X² (df)</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">p</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">Adjusted p</th>
                        <th scope="col" className="py-1.5 px-2 font-normal text-right">ŵ</th>
                        <th scope="col" className="py-1.5 pl-2 font-normal text-right">Detectable w</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tests.map((t) => (
                        <tr key={t.id} className="border-b border-hairline/50">
                          <td>{t.stream}</td>
                          <td>{`${FAMILY_LABEL[t.family]} · ${t.scope}`}</td>
                          <td className="font-mono text-[11px] whitespace-nowrap">{`${t.from} → ${t.to}`}</td>
                          <td>{fmt(t.n)}</td>
                          <td>{t.excluded || ""}</td>
                          <td>{t.status === "ok" ? `${fmtNum(t.statistic)} (${t.df})` : "not run"}</td>
                          <td>{t.p === null ? "—" : `${fmtP(t.p)}${t.pMethod === "monte-carlo" ? " MC" : ""}`}</td>
                          <td>{fmtP(t.pBH)}</td>
                          <td>{fmtNum(t.w, 3)}</td>
                          <td>{fmtNum(t.mdeW, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="limits" className="space-y-4">
        <h2 id="limits" className="t-h2">What these results can and can&rsquo;t tell you</h2>
        <HonestyNote>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              A result that is not significant is not proof of perfect randomness. It means no deviation larger than
              the detectable effect shown was found by that particular test.
            </li>
            <li>
              A significant result is not evidence of manipulation. Before anything else it could be one of the
              expected chance results, a data error in our archive, a change of machine or procedure inside the period,
              or a test assumption that does not hold. Operational changes are only stated here when officially
              documented.
            </li>
            <li>
              These tests are recomputed after every refresh. Checking a growing sample over and over and stopping when
              something crosses 0.05 inflates false alarms (&ldquo;optional stopping&rdquo;), so treat this page as
              monitoring, not as a confirmatory study.
            </li>
            <li>
              Passing every test here does not make any number more or less likely in the next draw. Independent draws
              have no memory.
            </li>
          </ul>
        </HonestyNote>
      </section>

      <section aria-labelledby="repro">
        <h2 id="repro" className="t-h2">Reproducibility</h2>
        <dl className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-small text-fg-secondary">
          <Def term="Method version">{r.methodVersion}</Def>
          <Def term="Computed">{new Date(r.generatedAt).toISOString().replace("T", " ").slice(0, 16)} UTC</Def>
          <Def term="Monte Carlo">
            {fmt(r.monteCarloReps)} simulations per test; seed derived from base seed {r.baseSeed} and the test id (mulberry32)
          </Def>
          <Def term="Runtime">Node {r.runtime.node}</Def>
          <Def term="Code">scripts/randomness.ts, lib/stats/randomness.ts, lib/stats/chisq.ts</Def>
          <Def term="Data">lib/data/&lt;game&gt;.json; SHA-256 of each listed below</Def>
        </dl>
        <details className="mt-3">
          <summary className="cursor-pointer text-small text-fg-secondary">Dataset checksums</summary>
          <ul className="mt-2 font-mono text-[11px] text-fg-tertiary space-y-0.5">
            {r.datasets.map((d) => (
              <li key={d.game}>
                {d.game} · {fmt(d.records)} records · {d.sha256}
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel-inner p-4">
      <div className="text-[11px] uppercase tracking-[0.14em] text-fg-tertiary font-mono">{label}</div>
      <div className="mt-1 font-display text-[24px] tabular-nums text-fg-primary">{value}</div>
      {note && <div className="mt-0.5 text-[11px] text-fg-tertiary">{note}</div>}
    </div>
  );
}

function Def({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="inline text-fg-primary">{term}: </dt>
      <dd className="inline">{children}</dd>
    </div>
  );
}
