/**
 * Site-wide figures computed from lib/data/meta.json — the ONE place copy
 * should get counts, state lists and "deepest archive" claims from.
 *
 * Before this existed the same facts were typed by hand in a dozen places and
 * drifted apart: the homepage said "five states" under a hero that said
 * fourteen, three different games were each called "the deepest record on
 * the site", and the footer's draw total lagged the data by 25,000 rows.
 */
import { META, GAME_LABELS, STATE_LABEL, isBallGame } from "@/lib/data";
import { ALL_GAMES, type Game } from "@/lib/types";

type GameMeta = { count: number; earliest: string; latest: string; stale?: boolean; ageDays?: number | null };
const metaOf = (g: Game) => (META as any)[g] as GameMeta | undefined;

const live = ALL_GAMES.filter((g) => metaOf(g)?.count);
const digitGames = live.filter((g) => !isBallGame(g));
const stateCodes = [...new Set(digitGames.map((g) => g.split("-")[0]))];
const byEarliest = (gs: Game[]) => [...gs].sort((a, b) => (metaOf(a)!.earliest < metaOf(b)!.earliest ? -1 : 1));

const oldestDigit = byEarliest(digitGames)[0];
const oldestPick3 = byEarliest(digitGames.filter((g) => g.endsWith("pick3")))[0];

/** Round DOWN to a clean figure so "more than N" is always literally true. */
export function floorTo(n: number, step: number): number {
  return Math.floor(n / step) * step;
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
/** "fourteen" for 14; digits above twenty. */
export const inWords = (n: number) => NUMBER_WORDS[n] ?? String(n);

/** "A, B and C" */
export const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export const SITE_STATS = {
  totalDraws: live.reduce((a, g) => a + metaOf(g)!.count, 0),
  gameCount: live.length,
  digitGameCount: digitGames.length,
  nationalGameCount: live.filter(isBallGame).length,
  stateCount: stateCodes.length,
  /** Alphabetical state names with data. */
  stateNames: stateCodes.map((c) => STATE_LABEL[c]).sort(),
  /** States offering a 4-digit game. */
  pick4StateCount: new Set(digitGames.filter((g) => g.endsWith("pick4")).map((g) => g.split("-")[0])).size,
  oldestDigit: { game: oldestDigit, label: GAME_LABELS[oldestDigit], earliest: metaOf(oldestDigit)!.earliest },
  oldestPick3: { game: oldestPick3, label: GAME_LABELS[oldestPick3], earliest: metaOf(oldestPick3)!.earliest },
  earliestYear: Number(metaOf(oldestDigit)!.earliest.slice(0, 4)),
  lastUpdated: (META as any).lastCsvUpdated as string | undefined,
};

/** "more than 350,000" */
export const drawsPhrase = () => `more than ${floorTo(SITE_STATS.totalDraws, 10_000).toLocaleString("en-US")}`;

/** "Month YYYY" for an ISO date. */
export const monthYear = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

/** Per-game freshness for status displays. */
export function freshness(g: Game) {
  const m = metaOf(g);
  return m ? { count: m.count, earliest: m.earliest, latest: m.latest, stale: !!m.stale, ageDays: m.ageDays ?? null } : null;
}
