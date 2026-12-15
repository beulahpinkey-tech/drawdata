/**
 * Descriptive statistics over the most recent draws of a combination index.
 *
 * Nothing here ranks or scores combinations. Four-digit draws are
 * independent and uniform; a window summary describes the past only.
 */

import type { ComboDraw, ComboIndex } from "./index-build";
import { COMBO_POSITIONS, comboDigits } from "./universe";

export type WindowAnalysis = {
  /** Draws actually analysed, newest first. Fewer than requested is normal. */
  draws: ComboDraw[];
  requested: number;
  analysed: number;
  uniqueCombos: number;
  repeatedCombos: { combo: number; count: number }[];
  /** [position][digit] counts inside the window. */
  positionDigits: number[][];
  /** Overall digit counts 0–9 inside the window. */
  digitTotals: number[];
  /** Gaps, in draws, between successive appearances of a repeated combo. */
  repeatIntervals: number[];
  /** How many of the window's combos have k all-time hits, index = k. */
  hitCountSpread: number[];
};

/** Descriptive statistics over the most recent `size` draws. */
export function analyzeWindow(index: ComboIndex, size: number): WindowAnalysis {
  const draws = index.recent(size); // newest first
  const chronological = [...draws].reverse();

  const seen = new Map<number, number[]>(); // combo → positions in window
  chronological.forEach((d, i) => {
    const list = seen.get(d.combo);
    if (list) list.push(i);
    else seen.set(d.combo, [i]);
  });

  const positionDigits: number[][] = Array.from({ length: COMBO_POSITIONS }, () =>
    new Array(10).fill(0),
  );
  const digitTotals = new Array(10).fill(0);
  for (const d of chronological) {
    const digits = comboDigits(d.combo);
    for (let p = 0; p < COMBO_POSITIONS; p++) {
      positionDigits[p][digits[p]]++;
      digitTotals[digits[p]]++;
    }
  }

  const repeatedCombos: { combo: number; count: number }[] = [];
  const repeatIntervals: number[] = [];
  for (const [combo, positions] of seen) {
    if (positions.length < 2) continue;
    repeatedCombos.push({ combo, count: positions.length });
    for (let i = 1; i < positions.length; i++) repeatIntervals.push(positions[i] - positions[i - 1]);
  }
  repeatedCombos.sort((a, b) => b.count - a.count || a.combo - b.combo);

  const hitCountSpread: number[] = [];
  for (const combo of seen.keys()) {
    const k = index.countOf(combo);
    hitCountSpread[k] = (hitCountSpread[k] ?? 0) + 1;
  }
  for (let i = 0; i < hitCountSpread.length; i++) hitCountSpread[i] ??= 0;

  return {
    draws,
    requested: size,
    analysed: draws.length,
    uniqueCombos: seen.size,
    repeatedCombos,
    positionDigits,
    digitTotals,
    repeatIntervals,
    hitCountSpread,
  };
}
