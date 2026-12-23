/**
 * Source registry: where each dataset comes from, how it is fetched, and
 * what the upstream archive can and cannot give us. Shown on /data and
 * exported as docs/audit/SOURCE_MANIFEST.csv. Keep in step with scripts/fetch-*.ts.
 */
export type SourceInfo = {
  /** State code ("pa") or national game slug ("powerball"). */
  key: string;
  publisher: string;
  /** Public page or endpoint host the fetcher reads (no keys, no private URLs). */
  host: string;
  method: string;
  /** Known limitation of the upstream archive, if any. */
  limitation?: string;
  /** If set, the limitation applies only to these game slugs. */
  limitationGames?: string[];
  script: string;
};

export const SOURCES: SourceInfo[] = [
  { key: "ca", publisher: "California Lottery", host: "calottery.com", method: "Public results API", limitation: "Serves roughly the last six months only; history grows forward from our first collection (Feb 2026).", script: "scripts/fetch-ca.ts" },
  { key: "co", publisher: "Colorado Lottery", host: "coloradolottery.com", method: "Monthly drawing archive pages", script: "scripts/fetch-co.ts" },
  { key: "fl", publisher: "Florida Lottery", host: "floridalottery.com", method: "Results API used by the lottery's site", limitation: "Two-year rolling window; earlier history not yet sourced.", script: "scripts/fetch-fl.ts" },
  { key: "ga", publisher: "Georgia Lottery", host: "galottery.com", method: "Public Winning Numbers page, read in a headless browser (Sept 2026 onward); older history from the lottery's former public API", script: "scripts/fetch-ga.ts" },
  { key: "ma", publisher: "Massachusetts State Lottery", host: "masslottery.com", method: "Public draw-results API", script: "scripts/fetch-ma.ts" },
  { key: "md", publisher: "Maryland Lottery", host: "mdlottery.com", method: "Winning-numbers pages", limitation: "Roughly seven-month rolling window; history grows forward from Feb 2026.", script: "scripts/fetch-md.ts" },
  { key: "mi", publisher: "Michigan Lottery", host: "michiganlottery.com", method: "Public results API (monthly chunks)", script: "scripts/fetch-mi.ts" },
  { key: "nc", publisher: "North Carolina Education Lottery", host: "nclottery.com", method: "Official CSV download", limitation: "Lists two different Evening Pick 3 results on ~94 dates in promotion months; the regular draw is not identified in the file.", limitationGames: ["nc-pick3"], script: "scripts/fetch-nc.ts" },
  { key: "nj", publisher: "New Jersey Lottery", host: "njlottery.com", method: "Public draw-history API (per year)", limitation: "Archive starts March 2015.", script: "scripts/fetch-nj.ts" },
  { key: "ny", publisher: "New York Lottery (via NY Open Data)", host: "data.ny.gov", method: "Socrata open-data API", script: "scripts/fetch-ny.ts" },
  { key: "pa", publisher: "Pennsylvania Lottery", host: "palottery.pa.gov", method: "Public winning-numbers API (palottery.pa.gov/api/v1/lottery), incremental; history before Dec 2026 from the lottery's former yearly history files", script: "scripts/fetch-pa.ts" },
  { key: "tx", publisher: "Texas Lottery Commission", host: "texaslottery.com", method: "Official CSV exports, one per daily draw", script: "scripts/fetch-tx.ts" },
  { key: "wa", publisher: "Washington's Lottery", host: "walottery.com", method: "Past-drawings page", limitation: "About 180 days available; history grows forward from Dec 2025.", script: "scripts/fetch-wa.ts" },
  { key: "wi", publisher: "Wisconsin Lottery", host: "wilottery.com", method: "Draw-history pages; pre-2026 history from the lottery's downloadable file", limitation: "Single daily (6:15 PM) draw until 2020-06-14, filed as Evening.", script: "scripts/fetch-wi.ts" },
  { key: "powerball", publisher: "Multi-State Lottery Association (published by the Pennsylvania Lottery)", host: "palottery.pa.gov", method: "Public winning-numbers API (palottery.pa.gov/api/v1/lottery), incremental; history before Dec 2026 from the lottery's former yearly history files", script: "scripts/fetch-powerball.ts" },
  { key: "megamillions", publisher: "Mega Millions (via NY Open Data)", host: "data.ny.gov", method: "Socrata open-data API", limitation: "Feed begins May 2002, after the game's 1996 launch as The Big Game.", script: "scripts/fetch-mm.ts" },
];

export const sourceFor = (game: string): SourceInfo | undefined =>
  SOURCES.find((s) => s.key === game || s.key === game.split("-")[0]);

/** The source's limitation if it applies to this particular game. */
export const limitationFor = (game: string): string | undefined => {
  const s = sourceFor(game);
  return s?.limitation && (!s.limitationGames || s.limitationGames.includes(game)) ? s.limitation : undefined;
};
