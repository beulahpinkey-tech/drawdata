/** Field definitions for a draw record; shown on /research and served as JSON. */
export type Field = { field: string; type: string; appliesTo: "all" | "digit games" | "ball games"; meaning: string };

export const DATA_DICTIONARY: { record: string; fields: Field[]; notes: string[] } = {
  record: "One row per drawing: one game, one local date, one draw stream.",
  fields: [
    { field: "game", type: "text", appliesTo: "all", meaning: "Dataset ID, e.g. pa-pick3, powerball." },
    { field: "date", type: "date (YYYY-MM-DD)", appliesTo: "all", meaning: "Draw date in the lottery's local time zone, as the lottery publishes it." },
    { field: "stream", type: "morning | midday | evening | night", appliesTo: "digit games", meaning: "Which of the day's drawings this is, using the lottery's label. Two streams on one date are separate, independent drawings." },
    { field: "digits", type: "text, 3 or 4 characters", appliesTo: "digit games", meaning: "Digits in the order drawn. Leading zeros are kept: 007 is not 7. Each digit is 0-9 and can repeat (drawn with replacement)." },
    { field: "whites", type: "5 whole numbers", appliesTo: "ball games", meaning: "Main numbers, sorted. Drawn without replacement, so no number repeats; order has no meaning." },
    { field: "special", type: "whole number", appliesTo: "ball games", meaning: "Powerball or Mega Ball, drawn from a separate pool." },
    { field: "era", type: "date (YYYY-MM-DD)", appliesTo: "ball games", meaning: "Start date of the rules in force. Pool sizes differ between eras, so counts from different eras are not comparable." },
  ],
  notes: [
    "Draw times are not stored: lotteries have changed them over the years and we have no sourced history.",
    "Add-on draws (Fireball, Wild Ball, Double Play, Double Draw) are not part of the archive.",
    "North Carolina Pick 3 lists two evening results on 94 promotion dates. The file doesn't say which is the regular draw, so both are kept.",
  ],
};
