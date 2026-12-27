# PowerballChecker integration — evaluation (2026-12-27)

**Recommendation: don't merge the pipelines. Keep each site's own fetcher, and use the other as a check.**

| Question | Finding |
|---|---|
| Why does coverage differ? | By design. PowerballChecker holds only the current 5/69 + 1/26 format, from 2015-10-07. DrawData holds every era since 1992-04-22. |
| Do they agree? | Yes: 1,450 of 1,450 shared draws are identical. |
| Is reuse lawful? | Both sites belong to the same owner, so nothing between them blocks reuse. The underlying results come from lottery sources under those sources' terms; sharing them internally doesn't change that. |
| Is a shared pipeline justified? | Not now. The sites have different sources, schedules and hosting. Two independent copies that agree are worth more than one shared copy, which would fail in both places at once. |
| Links between the sites? | None today. One contextual link is reasonable where it helps the reader, for example from PowerballChecker's methodology page to DrawData's Powerball history before 2015. No footer or site-wide links. |

**Possible next step:** a scheduled comparison of the shared draws that opens an issue when they differ. It needs changes in both repositories, so it is left for the owner to decide. PowerballChecker was only read, not changed.
