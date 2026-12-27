# Missing-data and source register — prioritized (updated 2026-12-27)

Each priority weighs research value, historical depth gained, and how likely a legitimate public source is. "Investigated" means checked in this project. Anything not marked investigated is a lead, not a finding. Do not interpolate or invent draws. A range with no source stays marked unavailable.

| Pri | Dataset | Gap | Status | Lead / next step |
|---|---|---|---|---|
| 1 | FL Pick 3 / Pick 4 | Everything before 2024-01 | **Official full history found (2026-12-23):** `files.floridalottery.com/exptkt/p3.pdf` (first draw 1988-04-29) and `p4.pdf` (1991-07-04), updated daily. Midday from 2008-05-19; Fireball from 2021-01-18. The `.htm` versions stopped in Aug 2025. | **Blocked on terms:** floridalottery.com/terms-of-use requires prior written consent to publish or distribute site content, with no exemption for winning numbers. Owner decision: request consent, or get legal advice on public-records status (Fla. Ch. 119). Then cross-check against our 2024+ rows and backfill. |
| 1 | WA Pick 3 (Daily Game) | Everything before 2025-12 | **Official full history found (2026-12-23):** `walottery.com/WinningNumbers/PastDrawings.aspx?gamename=dailygame&unittype=year&unitcount=YYYY`, years 1984–2026 (first draw 1984-01-18, as Triple Choice). HTML, about 42 requests. | **Blocked on terms:** the site's "Use of Site" terms (inside /Privacy/) say personal, non-commercial use only, and prohibit use of the materials on other websites. Owner decision as for Florida. |
| 1 | CA Daily 3 / Daily 4 | Everything before 2026-02 | **No official archive found (2026-12-23).** calottery.com returns HTTP 403 to automated clients, so its terms could not be read. data.ca.gov has no lottery dataset. | Not reachable by automation. Next: a person checks the site in a browser, or the owner files a California Public Records Act request for the full draw history. Launch dates are not verified (Daily 4: 2008-05-19 per an uncited Wikipedia entry). |
| 1 | MD Pick 3 / Pick 4 | Everything before 2026-02 | **No official archive found (2026-12-23).** mdlottery.com returns HTTP 403 to automated clients. opendata.maryland.gov has no lottery dataset. | Next: the owner files a Maryland Public Information Act request to MLGCA. Official milestones (mdgaming.com/?p=37243): Pick 3 first draw 1976-07-29; Pick 4 1983-04-08; midday draws added 1995-05-01; Sunday midday added 2004-05-23; Smartplay digital drawing system from 2022-12-19. |
| 2 | NC Pick 3 "Double Draw" dates | 94 dates with two Evening results | Unresolved (see DATA_QUALITY_REPORT.md) | Look for NC Education Lottery promotion announcements, to tag the promotional draw as its own stream. |
| – | PA midday 1997–2003 | No Midday records 1997-03-01 → 2003-02-10 | **Settled 2026-12-27:** the lottery's own API lists none either. It does not say whether draws were held. | Registered in `data/gap-register.json`. |
| 2 | WI 19 June dates (2009, 2010, 2013) | Two results per date in the official export | Unresolved. lottery.net lists the same two. The first is kept; the second is not published. | Ask the Wisconsin Lottery which was the regular draw. |
| 3 | MA Numbers Game evening 2010-10-21 | Draw 12766 has no result in the official archive | **Confirmed missing 2026-12-27** (12765 and 12767 are listed) | Ask the Massachusetts Lottery for the result. |
| 3 | Illinois Pick 3 / Pick 4 | Not covered | `scripts/fetch-il.ts` exists but is not wired into precompute or CI | Review the fetcher, check source terms, wire it in. |
| 3 | Ohio, Virginia and other waitlist states | Not covered | Not investigated | Survey official sources for each (`lib/states.ts` lists the waitlist). |
| 3 | Mega Millions (The Big Game) 1996-09 → 2002-05 | Pre-2002 draws | The data.ny.gov feed starts 2002-05-17 (investigated) | The era table already defines 1996 to 2002. Needs a source for The Big Game's draws. |
| 4 | Draw times | Not stored for any game | Dates are local to the lottery, as published. The site checks freshness against US Eastern time, which is never earlier than any covered state's date. | Record each game's scheduled draw time and history from official game rules. |
| 4 | Historical draw calendars | Needed to confirm missing draws | **Inferred calendar in place (2026-12-23):** each stream's schedule is read from its own record per quarter. 368 candidates remain. 220 fall on recurring holidays. The other 148 were each checked at the source on 2026-12-27: 27 no draw due, 120 not in the lottery's archive either, 1 confirmed missing, 0 unexplained (`data/gap-register.json`). | Holiday dates are classed by recurrence, not by a published calendar. The WI summer-2019 gap was a parsing fault (zeros left blank in the export); 43 draws were recovered. |

## Licensing

Reviewed so far (2026-12-23), from the backfill research:

- **Florida:** written consent required to "publish… distribute" site content.
- **Washington:** personal, non-commercial use only; use "on any other website… is prohibited".
- **California and Maryland:** terms unreadable (HTTP 403 to automated clients); not verified.

None of these terms carves out draw results, which are arguably facts and public records. The other 12 sources have not been reviewed. Before any backfill from these archives, bulk download or public API, the owner should get legal advice or written permission from each lottery.

Unofficial aggregators (for example lottery.net, lotteryusa.com) are cross-check candidates only and are never used as a source of published data.
