import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { HonestyNote } from "@/components/HonestyNote";
import { LabView } from "./LabView";
import { LabSuggestionPrompt } from "@/components/LabSuggestionPrompt";

export const metadata: Metadata = {
  title: "Formula Lab — Backtest a Lottery System",
  description:
    "Build a transformation rule from the previous draw and backtest it across every consecutive Pick 3 or Pick 4 draw on file. See the observed hit rate, its 95% confidence interval and an exact binomial test against the chance baseline. Descriptive, not predictive.",
  alternates: { canonical: "https://draw-data.com/lab" },
  openGraph: {
    type: "website",
    title: "Formula Lab — DrawData",
    description:
      "Backtest any number-derivation rule against every consecutive draw on file, with the chance baseline, a 95% confidence interval and an exact binomial test beside the observed rate.",
    url: "https://draw-data.com/lab",
    siteName: "DrawData",
  },
};

// schema.org SoftwareApplication — the Lab is a tool. Google has a
// distinct rich result for this type; surfacing the Lab as a free,
// browser-based tool widens our SERP eligibility beyond the homepage
// + per-game Dataset results.
const labJsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "DrawData Formula Lab",
  description:
    "Free, browser-based backtester for lottery number-derivation rules. Build a transformation, run it against every consecutive draw in history, compare to the chance baseline.",
  applicationCategory: "AnalyticsApplication",
  operatingSystem: "Any (web)",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  url: "https://draw-data.com/lab",
  publisher: { "@id": "https://draw-data.com/#org" },
  isAccessibleForFree: true,
};

export default function LabPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(labJsonLd) }}
      />
      <div className="border-b border-hairline bg-radial-amber">
        <div className="mx-auto max-w-narrow px-4 sm:px-6 py-10 sm:py-14">
          <div className="t-data-label">Formula Lab</div>
          <h1 className="mt-2 t-h1 text-fg-primary">
            Test a theory, <span className="text-brand-500">measure the noise.</span>
          </h1>
          <p className="mt-4 text-fg-secondary max-w-prose leading-body">
            Build a transformation rule from the previous draw — shifts, mirrors,
            swaps, anchors. We&rsquo;ll run it against every consecutive draw in
            history and show the empirical hit rate beside what pure chance predicts.
            Both straight and box matches are scored, each with a 95% confidence
            interval and an exact binomial test, and a split-half check shows whether
            an apparent difference holds up across both halves of history.
          </p>
          <p className="mt-3 text-fg-secondary max-w-prose leading-body">
            New to this? <Link href="/lab/experiments" className="underline">Seven short experiments</Link> on
            simulated fair draws show how chance alone produces convincing patterns.
          </p>
        </div>
      </div>
      <div className="mx-auto max-w-narrow px-4 sm:px-6 py-8 space-y-6">
        <HonestyNote tone="myth">
          The Lab is not a tipster. It is an honest scoreboard. Every rule is
          evaluated on its full historical record, and the result is reported with
          its uncertainty — random samples never land exactly on the baseline, and
          if you try enough rules, some will cross a significance line by luck alone.
          A past hit rate says nothing about the next draw. No candidate generated
          here is a recommendation.
        </HonestyNote>
        <Suspense
          fallback={
            <div className="panel p-8 text-center text-fg-tertiary text-small">
              Loading lab…
            </div>
          }
        >
          <LabView />
        </Suspense>
      </div>
      <LabSuggestionPrompt />
    </>
  );
}
