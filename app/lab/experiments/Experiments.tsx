"use client";

import { useState, type ReactNode } from "react";
import { DEFAULT_SEED, runAll, type Results } from "@/lib/lab/experiments";

const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const num = (n: number) => n.toLocaleString("en-US");

export function Experiments({ initial }: { initial: Results }) {
  const [r, setR] = useState(initial);
  const [text, setText] = useState(String(initial.seed));
  const valid = /^\d{1,9}$/.test(text);
  const run = (seed: number) => {
    setText(String(seed));
    setR(runAll(seed));
  };
  const { overfit: o, selection: s, clusters: c, discoveries: f, stopping: st } = r;
  const maxBin = Math.max(...f.histogram);

  return (
    <div className="space-y-6">
      <form
        className="panel p-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) run(Number(text));
        }}
      >
        <label className="text-small text-fg-secondary">
          Seed
          <input
            value={text}
            onChange={(e) => setText(e.target.value.trim())}
            inputMode="numeric"
            aria-invalid={!valid}
            aria-describedby="seed-help"
            className="ml-2 w-32 rounded-md border border-edge bg-panel px-3 py-1.5 font-mono text-[13px] text-fg-primary"
          />
        </label>
        <button type="submit" disabled={!valid} className="rounded-md bg-accent px-4 py-2 text-small font-medium text-ink disabled:opacity-50">
          Run
        </button>
        <button type="button" onClick={() => run(Math.floor(Math.random() * 1e9))} className="rounded-md border border-edge px-4 py-2 text-small text-fg-primary">
          Random seed
        </button>
        {r.seed !== DEFAULT_SEED && (
          <button type="button" onClick={() => run(DEFAULT_SEED)} className="px-2 py-2 text-small text-fg-secondary underline">
            Reset
          </button>
        )}
        <p id="seed-help" className="basis-full text-[12px] text-fg-tertiary">
          {valid ? "The same seed always gives the same draws, so anyone can repeat a result." : "Enter a whole number of up to 9 digits."}
        </p>
        <p role="status" className="sr-only">Showing results for seed {r.seed}</p>
      </form>

      <Card
        id="variation"
        title="Random variation"
        asks="How uneven can fair draws look?"
        means="Small samples are uneven even when nothing is wrong. The spread shrinks as draws add up; it isn't corrected by later draws, only diluted."
      >
        <Table
          caption="Share of the least and most common first digit by number of draws"
          head={["Draws", "Least common digit", "Most common digit"]}
          rows={r.variation.map((v) => [num(v.n), pct(v.lowest), pct(v.highest)])}
        />
      </Card>

      <Card
        id="overfitting"
        title="Overfitting"
        asks={`What happens if you try ${num(o.rulesTried)} rules and keep the best one?`}
        means="Search enough rules and one will fit the past by luck. The honest test is on draws the rule has never seen."
      >
        <Table
          caption="Hits by the best rule on the draws it was chosen on and on new draws"
          head={[`Rule: add ${o.rule} to the last draw`, "Hits", "Expected by chance"]}
          rows={[
            [`On the ${num(o.n)} draws used to pick it`, String(o.trainHits), String(o.expected)],
            [`On the next ${num(o.n)} draws`, String(o.testHits), String(o.expected)],
          ]}
        />
        <p className="mt-3 text-small text-fg-secondary">
          On its own, the first result has p = {o.trainP < 0.0001 ? "< 0.0001" : o.trainP.toFixed(4)}. Allowing for the{" "}
          {num(o.rulesTried)} rules tried, it is p = {o.trainPAdjusted >= 0.995 ? "1.00" : o.trainPAdjusted.toFixed(2)}.
        </p>
      </Card>

      <Card
        id="selection-bias"
        title="Selection bias"
        asks="What if only the lucky ones tell their story?"
        means="The stories are true and still misleading, because the people without a story stayed quiet. In the next period the storytellers do no better than anyone else on average."
      >
        <p className="text-small text-fg-secondary">
          {num(s.people)} people each follow one number for {num(s.n)} draws. The {s.storytellers} with {s.minHits} or
          more hits talk about it.
        </p>
        <Table
          caption="Average hits per person"
          head={["Group", "Average hits"]}
          rows={[
            ["Everyone", s.everyone.toFixed(2)],
            ["Storytellers, in the period they talk about", s.told.toFixed(2)],
            ["The same storytellers, in the next period", s.toldNext.toFixed(2)],
          ]}
        />
      </Card>

      <Card
        id="clustering"
        title="Clustering illusion"
        asks="What do streaks look like when nothing causes them?"
        means="Fair sequences are streakier than people expect. A list with no repeats would be the suspicious one."
      >
        <p className="text-small text-fg-secondary">The first 120 first digits. Highlighted digits repeat the one before them.</p>
        <p className="mt-2 font-mono text-[14px] leading-7 break-all">
          <span className="sr-only">Digits: {c.strip.join(" ")}</span>
          {c.strip.map((d, i) => (
            <span key={i} aria-hidden="true" className={i > 0 && c.strip[i - 1] === d ? "rounded-sm bg-cool/25 px-0.5 text-fg-primary underline" : "px-0.5 text-fg-secondary"}>
              {d}
            </span>
          ))}
        </p>
        <Table
          caption={`Streaks in ${num(c.n)} fair draws`}
          head={[`In ${num(c.n)} draws`, "Result"]}
          rows={[
            ["Back-to-back repeats", `${c.repeats} (about ${Math.round(c.expectedRepeats)} expected)`],
            ["Longest streak of one digit", `${c.longestRun} in a row`],
            ["Longest a digit stayed away", `${c.longestAbsence} draws`],
          ]}
        />
      </Card>

      <Card
        id="gamblers-fallacy"
        title="Gambler's fallacy"
        asks="Does a digit that has been absent become more likely?"
        means="The chance stays at 10% however long the digit has been away. Draws have no memory."
      >
        <Table
          caption="How often a digit appears next, by how long it has been absent"
          head={["Absent for", "Times checked", "Appeared next", "95% interval"]}
          rows={r.gambler.map((g) => [
            g.absent ? `${g.absent}+ draws` : "Any length",
            num(g.tries),
            pct(g.rate, 2),
            g.absent ? `${pct(g.ci.lo, 2)} to ${pct(g.ci.hi, 2)}` : "exact by design",
          ])}
        />
      </Card>

      <Card
        id="false-discoveries"
        title="False discoveries"
        asks={`What if you test ${f.tests} fair games for unfairness?`}
        means="At the usual 5% line, about 1 in 20 fair games gets flagged. Corrections for the number of tests remove nearly all of these false alarms."
      >
        <Table
          caption="Fair games wrongly flagged"
          head={["Method", `Flagged out of ${f.tests}`]}
          rows={[
            ["No correction (p < 0.05)", `${f.raw} (about ${f.expected} expected)`],
            ["Benjamini–Hochberg", String(f.bh)],
            ["Holm", String(f.holm)],
          ]}
        />
        <figure className="mt-4">
          <div className="flex h-24 items-end gap-1" role="img" aria-label={`P-values in ten equal bins from 0 to 1: ${f.histogram.join(", ")}`}>
            {f.histogram.map((n, i) => (
              <div key={i} className="flex-1 rounded-t-sm bg-cool opacity-70" style={{ height: `${(n / maxBin) * 100}%` }} />
            ))}
          </div>
          <figcaption className="mt-1 flex justify-between text-[11px] text-fg-tertiary font-mono">
            <span>p = 0</span>
            <span>P-values of fair games spread evenly</span>
            <span>p = 1</span>
          </figcaption>
        </figure>
      </Card>

      <Card
        id="optional-stopping"
        title="Stopping when it looks good"
        asks="What if you keep checking and stop at the first significant result?"
        means="Each extra look is another chance to be fooled. Decide how much data to collect before you start, or use a method built for repeated looks."
      >
        <Table
          caption="Share of fair games declared unfair"
          head={[`${num(st.studies)} studies of a fair game`, "Declared unfair"]}
          rows={[
            [`One test, after all ${num(st.looks * st.every)} draws`, pct(st.atEnd)],
            [`Testing every ${st.every} draws, stopping at the first p < 0.05`, pct(st.ever)],
          ]}
        />
      </Card>
    </div>
  );
}

function Card({ id, title, asks, means, children }: { id: string; title: string; asks: string; means: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="panel p-5 sm:p-6 scroll-mt-24">
      <h2 id={`${id}-h`} className="t-h2">{title}</h2>
      <p className="mt-1 mb-4 text-fg-secondary">{asks}</p>
      {children}
      <p className="mt-4 border-t border-hairline pt-3 text-small text-fg-secondary leading-body">{means}</p>
    </section>
  );
}

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-[13px] tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-fg-tertiary">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`py-2 font-normal ${i ? "pl-3 text-right" : "pr-3"}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[0]} className="border-b border-hairline">
              <th scope="row" className="py-2 pr-3 text-left font-normal text-fg-secondary">{row[0]}</th>
              {row.slice(1).map((v, i) => (
                <td key={i} className="py-2 pl-3 text-right font-mono text-fg-primary">{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
