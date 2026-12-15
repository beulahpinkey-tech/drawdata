export const runtime = "edge";

import { GameHeader } from "@/components/GameHeader";
import { HonestyNote } from "@/components/HonestyNote";
import { CarryoverView } from "./CarryoverView";
import type { Game } from "@/lib/types";
import { notFound } from "next/navigation";
import { spokeMetadata } from "@/lib/seo/spoke-meta";

export function generateMetadata({ params }: { params: { game: string } }) {
  return spokeMetadata(params.game, "carryover");
}

export default function CarryoverPage({ params }: { params: { game: string } }) {
  const game = params.game as Game;
  if (game === "powerball" || game === "megamillions") notFound();
  return (
    <>
      <GameHeader game={game} view="carryover & mirror" />
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
        <HonestyNote tone="myth">
          &ldquo;Carryover&rdquo; (a digit reappearing in the next draw) and &ldquo;mirror&rdquo; (a +5 sibling appearing)
          are popular player concepts. Each panel below puts the observed rate next to the exact rate a
          fair, independent draw would produce. Real samples never land exactly on that baseline — some
          drift is normal — and nothing about a past draw changes the odds of the next one.
        </HonestyNote>
        <CarryoverView game={game} />
      </div>
    </>
  );
}
