# Missing-data and source register — prioritized (2026-12-15)

Each priority weighs research value, historical depth gained, and how likely a legitimate public source is. "Investigated" means checked in this project. Anything not marked investigated is a lead, not a finding. Do not interpolate or invent draws. A range with no source stays marked unavailable.

| Pri | Dataset | Gap | Status | Lead / next step |
|---|---|---|---|---|
| 1 | CA Daily 3 / Daily 4 | Everything before 2026-02 (CA Daily 3 dates to 1989) | The current API serves about 6 months only (investigated) | Look for a full-history download on calottery.com, a California open-data portal, or California State Lottery annual reports. Check redistribution terms. |
| 1 | MD Pick 3 / Pick 4 | Everything before 2026-02 | The site shows about 7 months (investigated) | Look for an archive or search form on mdlottery.com, a Maryland open-data portal, or a public records request. |
| 1 | FL Pick 3 / Pick 4 | Everything before 2024-01 | The results API window is 2 years (investigated) | Look for floridalottery.com past-results files (historically offered as text downloads) and Florida's open-data portal. |
| 1 | WA Pick 3 | Everything before 2025-12 | The past-drawings page covers about 180 days (investigated) | Look for a walottery.com archive download or a Washington open-data portal. |
| 2 | NC Pick 3 "Double Draw" dates | 94 dates with two Evening results | Unresolved (see DATA_QUALITY_REPORT.md) | Look for NC Education Lottery promotion announcements, to tag the promotional draw as its own stream. |
| 2 | PA midday 1997–2003 | No Midday records 1997-03-01 → 2003-02-10 | Unverified | Check PA Lottery game history and press releases for when the midday draw ran. |
| 3 | Illinois Pick 3 / Pick 4 | Not covered | `scripts/fetch-il.ts` exists but is not wired into precompute or CI | Review the fetcher, check source terms, wire it in. |
| 3 | Ohio, Virginia and other waitlist states | Not covered | Not investigated | Survey official sources for each (`lib/states.ts` lists the waitlist). |
| 3 | Mega Millions (The Big Game) 1996-09 → 2002-05 | Pre-2002 draws | The data.ny.gov feed starts 2002-05-17 (investigated) | The era table already defines 1996 to 2002. Needs a source for The Big Game's draws. |
| 4 | Draw times and time zones | Not stored for any game | Schema gap (see ARCHITECTURE_AUDIT.md) | Record each game's scheduled draw time and history from official game rules. |
| 4 | Historical draw calendars | Needed to count genuinely missing draws | Not compiled | Days of the week and holiday rules per game and era, from game rules and annual reports. |

## Licensing

None of the 16 sources has been reviewed for redistribution terms in this batch. Winning numbers are generally treated as public facts, but each lottery's site terms should be checked before publishing bulk downloads or a public API.
