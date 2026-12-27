/**
 * Midday/Evening labels for California Daily 3.
 *
 * The API has no draw-time field, but DrawNumber rises by one per draw and
 * there are exactly two draws a day. So any date with both draws anchors the
 * count: `days` later, the midday draw is anchor + 2·days and the evening one
 * is one more. Before December 2026 a date's lone draw was always labelled
 * Evening, which published each afternoon's midday result under the wrong
 * stream until the evening draw arrived about 12 hours later.
 */
export type Numbered = { iso: string; drawNumber: number };

const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

/** Label per input draw; null when the count doesn't fit two draws a day. */
export function labelTwiceDaily(draws: Numbered[]): ("Midday" | "Evening" | null)[] {
  const byDate = new Map<string, number[]>();
  for (const d of draws) (byDate.get(d.iso) ?? byDate.set(d.iso, []).get(d.iso)!).push(d.drawNumber);
  const anchors = [...byDate]
    .filter(([, n]) => n.length === 2 && Math.abs(n[0] - n[1]) === 1)
    .map(([iso, n]) => ({ day: dayOf(iso), first: Math.min(...n) }))
    .sort((a, b) => a.day - b.day);
  return draws.map((d) => {
    if (!Number.isInteger(d.drawNumber) || anchors.length === 0) return null;
    const day = dayOf(d.iso);
    // Nearest complete date, so one skipped draw long ago can't shift today's label.
    const a = anchors.reduce((best, x) => (Math.abs(x.day - day) < Math.abs(best.day - day) ? x : best));
    const offset = d.drawNumber - (a.first + 2 * (day - a.day));
    return offset === 0 ? "Midday" : offset === 1 ? "Evening" : null;
  });
}
