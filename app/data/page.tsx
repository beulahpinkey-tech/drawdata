import Link from "next/link";
import type { Metadata } from "next";
import quality from "@/lib/data/quality.json";
import provenance from "@/lib/data/provenance.json";
import { META, GAME_LABELS } from "@/lib/data";
import type { Game } from "@/lib/types";
import { sourceFor, limitationFor } from "@/lib/sources";
import { HonestyNote } from "@/components/HonestyNote";

export const metadata: Metadata = {
  title: "Data Quality & Freshness",
  description:
    "Measured integrity checks for every DrawData dataset: record counts, date ranges, per-source freshness, duplicate and range checks, and open review items. Regenerated on every data refresh.",
  alternates: { canonical: "https://draw-data.com/data" },
};

type Q = typeof quality;
type G = Q["games"][number];

const fmt = (n: number) => n.toLocaleString("en-US");
const hardCount = (g: G) =>
  g.checks.duplicateKeys + g.checks.invalidShape + g.checks.outOfRange + g.checks.repeatedWhiteBall + g.checks.badDate + g.checks.futureDate;

export default function DataQualityPage() {
  const q = quality as Q;
  const reviewGames = q.games.filter((g) => g.checks.conflictingSameKey > 0 || g.streams.some((s) => s.longGaps.length > 0));
  const generated = new Date(q.generatedAt);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 space-y-10">
      <header>
        <div className="t-data-label">Data integrity</div>
        <h1 className="mt-2 t-h1">Data quality &amp; freshness</h1>
        <p className="mt-4 text-fg-secondary leading-body max-w-3xl">
          Every number on this page is measured from the datasets the site serves, regenerated on each data
          refresh. Nothing here is estimated. Last checked{" "}
          <span className="font-mono text-fg-primary">
            {generated.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })} UTC
          </span>
          .
        </p>
      </header>

      <section aria-labelledby="totals" className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <h2 id="totals" className="sr-only">Totals</h2>
        <Stat label="Records" value={fmt(q.totals.records)} />
        <Stat label="Datasets" value={String(q.totals.games)} />
        <Stat label="Integrity failures" value={String(q.totals.hardFailures)} tone={q.totals.hardFailures ? "hot" : "cool"} />
        <Stat label="Open review items" value={String(q.totals.conflictingSameKey + q.totals.longGapRuns + q.totals.unlabelledStream)} />
        <Stat label="Unexplained candidate missing draws" value={fmt(q.totals.candidateUnexplained)} />
      </section>

      <section aria-labelledby="per-source">
        <h2 id="per-source" className="t-h2">Per-dataset status</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl">
          &ldquo;Age&rdquo; is days since the newest draw we hold (Eastern time). Most games draw daily; Powerball and Mega
          Millions draw two or three times a week, so an age of a few days is normal for them.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[13px] tabular-nums">
            <caption className="sr-only">Record counts, date ranges, freshness and integrity results for each dataset</caption>
            <thead className="text-fg-tertiary text-left font-mono text-[11px] uppercase tracking-[0.12em]">
              <tr className="border-b border-hairline">
                <th scope="col" className="py-2 pr-3 font-normal">Dataset</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">Records</th>
                <th scope="col" className="py-2 px-3 font-normal">First</th>
                <th scope="col" className="py-2 px-3 font-normal">Latest</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">Age (days)</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">Failures</th>
                <th scope="col" className="py-2 pl-3 font-normal">Source</th>
              </tr>
            </thead>
            <tbody>
              {q.games.map((g) => {
                const m = (META as any)[g.game];
                const src = sourceFor(g.game);
                return (
                  <tr key={g.game} className="border-b border-hairline/60 align-top">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      <Link href={`/${g.game}`} className="text-fg-primary hover:underline">{GAME_LABELS[g.game as Game]}</Link>
                      {m?.stale && <span className="ml-2 text-hot font-mono text-[11px]">STALE</span>}
                    </th>
                    <td className="py-2 px-3 text-right">{fmt(g.records)}</td>
                    <td className="py-2 px-3 font-mono">{g.first}</td>
                    <td className="py-2 px-3 font-mono">{g.last}</td>
                    <td className="py-2 px-3 text-right">{g.ageDays}</td>
                    <td className={`py-2 px-3 text-right ${hardCount(g) ? "text-hot" : ""}`}>{hardCount(g)}</td>
                    <td className="py-2 pl-3 text-fg-secondary">
                      {src ? (
                        <>
                          {src.host}
                          {limitationFor(g.game) && <div className="text-[12px] text-fg-tertiary">{limitationFor(g.game)}</div>}
                        </>
                      ) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="review">
        <h2 id="review" className="t-h2">Open review items</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl">
          These are not errors in our processing, but they need a source-backed decision before they can be
          resolved. We list them rather than guess.
        </p>
        {reviewGames.length === 0 ? (
          <p className="mt-3 text-small">None.</p>
        ) : (
          <ul className="mt-4 space-y-4">
            {reviewGames.map((g) => (
              <li key={g.game} className="panel-inner p-4">
                <div className="text-fg-primary">{GAME_LABELS[g.game as Game]}</div>
                {g.checks.conflictingSameKey > 0 && (
                  <p className="mt-1 text-small text-fg-secondary">
                    {g.checks.conflictingSameKey} dates carry two different results for the same draw stream in the
                    official file (e.g. {g.conflicts.slice(0, 2).join("; ")}). Both are kept and counted; which one is the
                    regular draw has not been established.
                  </p>
                )}
                {g.streams.flatMap((s) =>
                  s.longGaps.map((r) => (
                    <p key={`${s.stream}${r.from}`} className="mt-1 text-small text-fg-secondary">
                      No {s.stream} records from <span className="font-mono">{r.from}</span> to{" "}
                      <span className="font-mono">{r.to}</span> ({fmt(r.days)} days). This may be a period when the draw
                      was not held, or a gap in our archive; it has not been verified against the lottery&rsquo;s records.
                    </p>
                  )),
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="calendar">
        <h2 id="calendar" className="t-h2">Scheduled days with no record</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl leading-body">
          Each draw stream&rsquo;s schedule is inferred from its own record, one calendar quarter at a time: a weekday
          counts as scheduled in a quarter if the stream drew on at least half of those weekdays. A scheduled day with
          no record is a <em>candidate</em> missing draw. Dates that recur year after year (such as 25 December) are
          almost always days the lottery does not draw, so they are counted separately. Across all datasets,{" "}
          {fmt(q.totals.candidateMissing)} of {fmt(q.totals.scheduledDays)} inferred scheduled days have no record;{" "}
          {fmt(q.totals.candidateUnexplained)} of those fall on non-recurring dates. Nothing is filled in.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-[13px] tabular-nums">
            <caption className="sr-only">Inferred scheduled days, days with records, and candidate missing draws per stream</caption>
            <thead className="text-fg-tertiary text-left font-mono text-[11px] uppercase tracking-[0.12em]">
              <tr className="border-b border-hairline">
                <th scope="col" className="py-2 pr-3 font-normal">Dataset · stream</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">Scheduled days</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">On recurring dates</th>
                <th scope="col" className="py-2 px-3 font-normal text-right">Unexplained</th>
                <th scope="col" className="py-2 pl-3 font-normal">Longest unexplained runs (no record in between)</th>
              </tr>
            </thead>
            <tbody>
              {q.games.flatMap((g) =>
                g.streams
                  .filter((s) => s.calendar.candidateMissing > 0)
                  .map((s) => (
                    <tr key={`${g.game}${s.stream}`} className="border-b border-hairline/60 align-top">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        {GAME_LABELS[g.game as Game]} <span className="text-fg-tertiary">· {s.stream}</span>
                      </th>
                      <td className="py-2 px-3 text-right">{fmt(s.calendar.scheduledDays)}</td>
                      <td className="py-2 px-3 text-right">
                        {s.calendar.onRecurringDates}
                        {s.calendar.recurring.length > 0 && (
                          <div className="text-[11px] text-fg-tertiary font-mono">
                            {s.calendar.recurring.map((r) => `${r.monthDay} ×${r.count}`).join(", ")}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right">{s.calendar.unexplained}</td>
                      <td className="py-2 pl-3 font-mono text-[12px] text-fg-secondary">
                        {s.calendar.topRuns.slice(0, 3).map((r) => (r.days > 1 ? `${r.from} → ${r.to} (${r.days} scheduled days)` : r.from)).join("; ") || "—"}
                      </td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="provenance">
        <h2 id="provenance" className="t-h2">Raw-file provenance</h2>
        <p className="mt-2 text-small text-fg-secondary max-w-3xl leading-body">
          Each of the {Object.keys(provenance.files).length} raw source files is checksummed (SHA-256) on every refresh
          and compared row by row with its previous committed version. Our fetchers only ever add draws, so a draw that
          is removed or changes its numbers is flagged as a possible correction and must be explained.{" "}
          {(() => {
            const flagged = Object.entries(provenance.files).flatMap(([path, f]) =>
              f.history.filter((h) => h.removed || h.changed).map((h) => ({ path, ...h })),
            );
            return flagged.length === 0 ? (
              <>No removed or changed draws have been recorded since tracking began.</>
            ) : (
              <>
                Recorded corrections:{" "}
                {flagged.slice(0, 5).map((f) => `${f.path} on ${f.at.slice(0, 10)} (${f.removed} removed, ${f.changed} changed)`).join("; ")}.
              </>
            );
          })()}
        </p>
        <details className="mt-3">
          <summary className="cursor-pointer text-small text-fg-secondary">Checksums and last change per file</summary>
          <ul className="mt-2 font-mono text-[11px] text-fg-tertiary space-y-0.5">
            {Object.entries(provenance.files).map(([path, f]) => (
              <li key={path}>
                {path} · {fmt(f.rows)} rows · {f.first} → {f.last} · last changed {f.lastChangedAt.slice(0, 10)} · {f.sha256}
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section aria-labelledby="method">
        <h2 id="method" className="t-h2">What is checked, and what isn&rsquo;t yet</h2>
        <div className="mt-3 grid md:grid-cols-2 gap-6 text-small text-fg-secondary leading-body">
          <div>
            <h3 className="text-fg-primary">Checked on every refresh (a failure blocks publishing)</h3>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Exact duplicate records (same date, draw and numbers)</li>
              <li>Wrong number of digits or balls</li>
              <li>Digits outside 0–9; balls outside the pool of the rule era in force on that date</li>
              <li>Repeated white balls in one draw</li>
              <li>Unparseable or future dates</li>
            </ul>
            <h3 className="mt-4 text-fg-primary">Measured and listed for review</h3>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>Scheduled days with no record, against each stream&rsquo;s inferred schedule (above)</li>
              <li>Dates with two different results for one draw</li>
              <li>Runs of more than {q.gapReviewDays} days without a record</li>
            </ul>
          </div>
          <div>
            <h3 className="text-fg-primary">Not yet measured</h3>
            <ul className="mt-2 list-disc pl-5 space-y-1">
              <li>
                Official draw calendars. Missing draws are judged against a schedule inferred from the data, so a
                suspension that covers most of a quarter, or a schedule change part-way through one, can be under- or
                mis-counted until each game&rsquo;s official calendar is compiled.
              </li>
              <li>Cross-checks against a second independent source.</li>
              <li>Historical corrections issued by lotteries after publication.</li>
            </ul>
          </div>
        </div>
        <HonestyNote>
          A clean result here means the data is internally consistent and matches the format and rules we expect.
          It does not prove every record matches the official draw: that requires the cross-source checks listed above.
        </HonestyNote>
      </section>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "hot" | "cool" }) {
  return (
    <div className="panel-inner p-4">
      <div className="text-[11px] uppercase tracking-[0.14em] text-fg-tertiary font-mono">{label}</div>
      <div className={`mt-1 font-display text-[24px] tabular-nums ${tone === "hot" ? "text-hot" : tone === "cool" ? "text-cool" : "text-fg-primary"}`}>
        {value}
      </div>
    </div>
  );
}
