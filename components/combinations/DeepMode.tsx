"use client";

/**
 * Deep mode — the whole 10,000-combination universe at once and the last 50
 * draws in detail. Descriptive only: it shows what has been drawn and ranks
 * nothing. (An earlier "Generate 5" ranking of combinations by frequency and
 * time since last hit was removed in Dec 2026: it was a hot/overdue ranking
 * in all but name.)
 */

import { useEffect, useMemo, useState } from "react";
import { HonestyNote } from "@/components/HonestyNote";
import { comboLabel } from "@/lib/combos/universe";
import type { ComboIndex } from "@/lib/combos/index-build";
import { analyzeWindow } from "@/lib/combos/engine";
import { ComboUniverse } from "./ComboUniverse";
import { TierLegend } from "./ComboAnalysis";
import { fmtDate, streamLabel, tierColor } from "./tiers";

const WINDOW_SIZE = 50;

const PHASES = [
  "Analysing 10,000 combinations…",
  "Last 50 draws loaded",
  "Historical mapping loaded",
  "Position frequencies calculated",
  "Combination scores calculated",
];

export function DeepMode({
  index,
  selected,
  onSelect,
  onBack,
}: {
  index: ComboIndex | null;
  selected: number;
  onSelect: (combo: number) => void;
  onBack: () => void;
}) {
  const window50 = useMemo(() => (index ? analyzeWindow(index, WINDOW_SIZE) : null), [index]);
  const [universeHeight, setUniverseHeight] = useState(420);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const apply = () => setUniverseHeight(mq.matches ? 300 : 420);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-accent font-mono">
            Deep mode
          </div>
          <h2 className="mt-1 font-display text-[26px] sm:text-[30px] leading-tight">
            The full 10,000-combination universe
          </h2>
        </div>
        <button type="button" onClick={onBack} className="btn btn-ghost h-11 px-4 text-[13px]">
          ← Back to the reel
        </button>
      </div>

      <section className="panel p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[12px] text-dim">
            One point per combination, positioned the same way every time. Hover or tap a point for
            its count; click to open it in the reel.
          </p>
          <TierLegend />
        </div>
        <div className="mt-4 rounded-md border border-edge bg-[color:var(--bg-base)]/40 overflow-hidden">
          <ComboUniverse
            index={index}
            selected={selected}
            onSelect={onSelect}
            height={universeHeight}
          />
        </div>
        <UniverseFigures index={index} />
      </section>

      <Last50 index={index} window50={window50} onSelect={onSelect} />

      <HonestyNote tone="myth">
        A four-digit draw has 10,000 equally likely outcomes, and every draw is independent of the
        ones before it. Everything on this page describes what has already been drawn; none of it
        makes any combination more or less likely next time, including 0000.
      </HonestyNote>
    </div>
  );
}

function UniverseFigures({ index }: { index: ComboIndex | null }) {
  const dist = index?.distribution();
  const rows: [string, string][] = [
    ["10,000 possible sets", "the fixed universe"],
    ["Seen historically", dist ? dist.seen.toLocaleString() : "—"],
    ["Never seen", dist ? dist.neverSeen.toLocaleString() : "—"],
    ["Total draws", index ? index.totalDraws.toLocaleString() : "—"],
    ["Most common hit count", dist ? `${dist.modeCount}` : "—"],
    ["Average hits per combination", dist ? dist.meanCount.toFixed(2) : "—"],
    ["Median hits", dist ? dist.medianCount.toFixed(1) : "—"],
    ["Maximum hits", dist ? dist.maxCount.toLocaleString() : "—"],
  ];
  return (
    <details className="mt-4 group">
      <summary className="cursor-pointer list-none text-[12px] text-dim hover:text-text transition-colors min-h-11 flex items-center gap-2">
        <span className="text-[10px] uppercase tracking-[0.16em] font-mono">
          Figures behind this graphic
        </span>
        <span aria-hidden className="group-open:hidden">▼</span>
        <span aria-hidden className="hidden group-open:inline">▲</span>
      </summary>
      <dl className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-3">
        {rows.slice(1).map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] uppercase tracking-[0.14em] font-mono text-dim">{label}</dt>
            <dd className="mt-0.5 text-[15px] tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Last50({
  index,
  window50,
  onSelect,
}: {
  index: ComboIndex | null;
  window50: ReturnType<typeof analyzeWindow> | null;
  onSelect: (combo: number) => void;
}) {
  if (!index || !window50) {
    return (
      <section className="panel p-6 text-center text-[13px] text-dim">Loading draw history…</section>
    );
  }
  if (window50.analysed === 0) {
    return (
      <section className="panel p-6 text-[13px] text-dim">
        No draws match this selection, so there is no recent window to analyse.
      </section>
    );
  }

  const chronological = [...window50.draws].reverse();
  const maxDigit = Math.max(...window50.digitTotals);
  const repeats = window50.repeatedCombos.reduce((sum, r) => sum + r.count - 1, 0);
  const meanInterval = window50.repeatIntervals.length
    ? (
        window50.repeatIntervals.reduce((a, b) => a + b, 0) / window50.repeatIntervals.length
      ).toFixed(1)
    : "—";

  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-dim font-mono">
            Recent activity
          </div>
          <h3 className="mt-1 font-display text-[22px]">
            Last {window50.analysed} draws
          </h3>
        </div>
        <div className="text-[11px] font-mono text-dim">
          {fmtDate(chronological[0]?.date)} → {fmtDate(chronological[chronological.length - 1]?.date)}
        </div>
      </div>

      <ol className="mt-4 flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1">
        {chronological.map((d, i) => (
          <li key={`${d.date}-${d.stream}-${i}`} className="shrink-0">
            <button
              type="button"
              onClick={() => onSelect(d.combo)}
              title={`${d.date} · ${streamLabel(d.stream)}`}
              className="flex min-h-11 flex-col items-center gap-1 rounded-sm border border-edge px-2 py-1.5 hover:border-accent/50 transition-colors"
            >
              <span className="font-mono tabular-nums text-[13px] tracking-[0.12em]">
                {comboLabel(d.combo)}
              </span>
              <span
                aria-hidden
                className="h-1 w-full rounded-pill"
                style={{ background: tierColor(index.countOf(d.combo)) }}
              />
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MiniStat label="Draws analysed" value={window50.analysed.toLocaleString()} />
        <MiniStat label="Unique combinations" value={window50.uniqueCombos.toLocaleString()} />
        <MiniStat label="Repeats in window" value={repeats.toLocaleString()} />
        <MiniStat label="Mean repeat interval" value={meanInterval} />
      </div>

      <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] font-mono text-dim">
            Digit frequency by position
          </div>
          <table className="mt-2 w-full text-[11px]">
            <caption className="sr-only">
              How often each digit 0–9 appeared in each of the four positions across the last{" "}
              {window50.analysed} draws
            </caption>
            <thead>
              <tr className="text-dim font-mono">
                <th scope="col" className="w-8 text-left font-normal">Pos</th>
                {Array.from({ length: 10 }, (_, d) => (
                  <th key={d} scope="col" className="font-normal tabular-nums">{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {window50.positionDigits.map((counts, p) => {
                const max = Math.max(1, ...counts);
                return (
                  <tr key={p}>
                    <th scope="row" className="text-left font-mono font-normal text-dim">
                      {p + 1}
                    </th>
                    {counts.map((c, d) => (
                      <td key={d} className="p-0.5">
                        <div className="relative h-7 rounded-sm border border-edge/60">
                          <div
                            aria-hidden
                            className="absolute inset-0 rounded-sm bg-accent"
                            style={{ opacity: (c / max) * 0.5 }}
                          />
                          <span className="relative flex h-full items-center justify-center tabular-nums">
                            {c}
                          </span>
                        </div>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-[0.16em] font-mono text-dim">
            Overall digit frequency
          </div>
          <ul className="mt-2 space-y-1.5">
            {window50.digitTotals.map((count, digit) => (
              <li key={digit} className="flex items-center gap-2 text-[11px]">
                <span className="w-3 font-mono tabular-nums text-dim">{digit}</span>
                <span className="relative h-2 flex-1 rounded-pill bg-white/[0.04]">
                  <span
                    className="absolute inset-y-0 left-0 rounded-pill bg-cool"
                    style={{ width: `${(count / Math.max(1, maxDigit)) * 100}%` }}
                  />
                </span>
                <span className="w-7 text-right font-mono tabular-nums">{count}</span>
              </li>
            ))}
          </ul>
          {window50.repeatedCombos.length > 0 && (
            <div className="mt-4">
              <div className="text-[10px] uppercase tracking-[0.16em] font-mono text-dim">
                Repeated in this window
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {window50.repeatedCombos.map((r) => (
                  <button
                    key={r.combo}
                    type="button"
                    onClick={() => onSelect(r.combo)}
                    className="rounded-sm border border-edge px-2 py-1 font-mono text-[11px] tabular-nums hover:border-accent/50 transition-colors"
                  >
                    {comboLabel(r.combo)} ×{r.count}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel-inner p-3">
      <div className="text-[10px] uppercase tracking-[0.14em] font-mono text-dim">{label}</div>
      <div className="mt-1 font-display text-[22px] tabular-nums">{value}</div>
    </div>
  );
}
