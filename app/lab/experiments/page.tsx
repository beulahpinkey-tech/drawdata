import type { Metadata } from "next";
import Link from "next/link";
import { HonestyNote } from "@/components/HonestyNote";
import { DEFAULT_SEED, runAll } from "@/lib/lab/experiments";
import { Experiments } from "./Experiments";

export const metadata: Metadata = {
  title: "Probability Experiments — How Chance Fakes a Pattern",
  description:
    "Seven repeatable experiments on simulated fair draws: random variation, overfitting, selection bias, the clustering illusion, the gambler's fallacy, false discoveries and optional stopping. Change the seed and run them again.",
  alternates: { canonical: "https://draw-data.com/lab/experiments" },
};

export default function ExperimentsPage() {
  return (
    <div className="mx-auto max-w-narrow px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <header>
        <div className="t-data-label">
          <Link href="/lab" className="hover:underline">Formula Lab</Link> · Experiments
        </div>
        <h1 className="mt-2 t-h1">How chance fakes a pattern</h1>
        <p className="mt-4 text-fg-secondary max-w-prose leading-body">
          Every draw on this page is simulated and fair: each digit has exactly a 1 in 10 chance, every time. So any
          pattern you see is made by chance, or by the way the question was asked.
        </p>
      </header>
      <Experiments initial={runAll(DEFAULT_SEED)} />
      <HonestyNote>
        These simulations use no real draws. They show how misleading results arise; they can&rsquo;t show that any real
        lottery is or isn&rsquo;t fair. For tests of the real records, see the{" "}
        <Link href="/randomness" className="underline">Randomness Observatory</Link>.
      </HonestyNote>
    </div>
  );
}
