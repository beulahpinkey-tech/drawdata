import type { Metadata } from "next";
import Link from "next/link";
import manifest from "@/public/research/manifest.json";
import corrections from "@/data/corrections.json";
import randomness from "@/lib/data/randomness.json";
import quality from "@/lib/data/quality.json";
import { DATA_DICTIONARY } from "@/lib/research/dictionary";
import { DATA_NOTICE } from "@/lib/seo/dataset";

export const metadata: Metadata = {
  title: "Research, Methods & Data Dictionary",
  description:
    "What DrawData has found, how it was measured, and the files behind it: findings, methods, data dictionary, source manifest with checksums, corrections and reuse rights.",
  alternates: { canonical: "https://draw-data.com/research" },
};

const fmt = (n: number) => n.toLocaleString("en-US");

const FILES = [
  { href: "/research/manifest.json", name: "Source manifest", what: "Every dataset's source, date range, record count and checksum" },
  { href: "/research/data-dictionary.json", name: "Data dictionary", what: "What each field means" },
  { href: "/research/corrections.json", name: "Corrections", what: "Every changed draw, with the evidence" },
  { href: "/research/gap-register.json", name: "Gap register", what: "Dates with no record that were checked at the source" },
];

export default function ResearchPage() {
  const s = randomness.summary;
  const t = quality.totals;
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-12 space-y-10">
      <header>
        <div className="t-data-label">Research</div>
        <h1 className="mt-2 t-h1">Findings, methods and data</h1>
        <p className="mt-4 text-fg-secondary leading-body max-w-prose">
          DrawData studies {fmt(manifest.records)} past draws in {manifest.datasets.length} datasets. The data describes
          what happened. It can&rsquo;t predict a future draw.
        </p>
        <p className="mt-2 text-small text-fg-tertiary">
          Dataset version <span className="font-mono">{manifest.version}</span>
        </p>
      </header>

      <section aria-labelledby="findings" className="space-y-4">
        <h2 id="findings" className="t-h2">Findings</h2>
        <Finding title={s.holmBelowAlpha === 0 ? "No dataset stands out from chance once every test is counted" : "A few tests stand out from chance and need a closer look"} href="/randomness" link="Tests and methods">
          Of {s.run} tests, {s.rawBelowAlpha} fell below p = 0.05; about {Math.round(s.expectedBelowAlphaIfAllNull)} would
          by chance alone. After correcting for the number of tests, {s.holmBelowAlpha} remain. That doesn&rsquo;t prove
          the draws are perfectly random: small effects could go undetected, and the page lists how small.
        </Finding>
        <Finding title="Official result files contain errors" href="/data#corrections" link="All corrections">
          Comparing sources led to {corrections.length} corrections. In one state&rsquo;s file, zeros had been left blank
          for a summer; in another, a promotional second drawing had replaced the regular one; and one national feed
          still lists a Mega Ball that was misread on air in 2022.
        </Finding>
        <Finding title="Most gaps in the record are days with no draw" href="/data#calendar" link="Gap by gap">
          {fmt(t.candidateMissing)} of {fmt(t.scheduledDays)} expected draw days have no record. Most are 25 December.{" "}
          {t.gapsConfirmedMissing} result is confirmed missing from the lottery&rsquo;s own archive.
        </Finding>
        <Finding title="Chance alone produces convincing patterns" href="/lab/experiments" link="Try the experiments">
          On simulated fair draws, checking repeatedly and stopping at the first &ldquo;significant&rdquo; result flags a
          fair game several times more often than the 5% the test promises.
        </Finding>
      </section>

      <section aria-labelledby="methods">
        <h2 id="methods" className="t-h2">Methods</h2>
        <ul className="mt-3 list-disc pl-5 space-y-2 text-small text-fg-secondary leading-body">
          <li><strong className="text-fg-primary">Collection.</strong> Results come from each lottery&rsquo;s official site or open-data feed, twice a day. Published draws can&rsquo;t be deleted or silently changed by a source.</li>
          <li><strong className="text-fg-primary">Validation.</strong> Two separately written programs check every record for real dates, valid numbers under the rules of the day, duplicates and leading zeros.</li>
          <li><strong className="text-fg-primary">Statistics.</strong> Rates come with 95% intervals and exact tests. The Observatory reports effect sizes, the smallest effect each test could detect, and Holm and Benjamini–Hochberg corrections. Results are cross-checked against SciPy and statsmodels.</li>
          <li><strong className="text-fg-primary">Rule changes.</strong> Powerball and Mega Millions have changed their number pools several times, so frequencies are only compared within one set of rules.</li>
        </ul>
      </section>

      <section aria-labelledby="files">
        <h2 id="files" className="t-h2">Files</h2>
        <ul className="mt-3 divide-y divide-hairline">
          {FILES.map((f) => (
            <li key={f.href} className="py-3">
              <a href={f.href} className="text-fg-primary underline">{f.name}</a>
              <span className="text-small text-fg-secondary"> (JSON) · {f.what}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="dictionary">
        <h2 id="dictionary" className="t-h2">Data dictionary</h2>
        <p className="mt-2 text-small text-fg-secondary">{DATA_DICTIONARY.record}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Fields of a draw record</caption>
            <thead className="text-left text-fg-tertiary">
              <tr className="border-b border-hairline">
                <th scope="col" className="py-2 pr-3 font-normal">Field</th>
                <th scope="col" className="py-2 px-3 font-normal">Used in</th>
                <th scope="col" className="py-2 pl-3 font-normal">Meaning</th>
              </tr>
            </thead>
            <tbody>
              {DATA_DICTIONARY.fields.map((f) => (
                <tr key={f.field} className="border-b border-hairline align-top">
                  <th scope="row" className="py-2 pr-3 text-left font-mono font-normal text-fg-primary">{f.field}</th>
                  <td className="py-2 px-3 text-fg-secondary">{f.appliesTo}</td>
                  <td className="py-2 pl-3 text-fg-secondary">{f.meaning} <span className="text-fg-tertiary">({f.type})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 list-disc pl-5 space-y-1 text-small text-fg-secondary">
          {DATA_DICTIONARY.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      </section>

      <section aria-labelledby="rights">
        <h2 id="rights" className="t-h2">Rights and citation</h2>
        <p className="mt-2 text-small text-fg-secondary leading-body">
          Each lottery publishes its results under its own terms, and some restrict reuse. DrawData doesn&rsquo;t offer
          bulk downloads and can&rsquo;t license the underlying results; for reuse, go to the lottery named in the source
          manifest. If a figure here differs from the lottery&rsquo;s, the lottery&rsquo;s is the official one.
        </p>
        <p className="mt-2 text-small text-fg-secondary leading-body">
          {DATA_NOTICE.name}, version {DATA_NOTICE.version}, {DATA_NOTICE.date}.
        </p>
        <p className="mt-3 text-small text-fg-secondary leading-body">
          To cite: DrawData, &ldquo;Historical draw archive&rdquo;, version{" "}
          <span className="font-mono">{manifest.version}</span>, https://draw-data.com/research.
        </p>
      </section>
    </div>
  );
}

function Finding({ title, href, link, children }: { title: string; href: string; link: string; children: React.ReactNode }) {
  return (
    <article className="panel-inner p-5">
      <h3 className="text-fg-primary">{title}</h3>
      <p className="mt-2 text-small text-fg-secondary leading-body">{children}</p>
      <Link href={href} className="mt-2 inline-block text-small underline">{link}</Link>
    </article>
  );
}
