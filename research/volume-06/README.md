# Volume VI: Multiple Testing and False Discoveries

Read [PAPER.md](PAPER.md).

| File | What it is |
|---|---|
| `PAPER.pdf` | The paper as a PDF (not in the checksums: PDF files embed their creation time) |
| `run.ts` | Computes every number and writes the paper |
| `paper.ts` | The paper's text, with numbers filled in from the results |
| `observed-pvalues.json` | Frozen p-values from the Randomness Observatory, with their dataset version |
| `results.json` | All computed results |
| `references.bib` | Bibliography (BibTeX) |
| `CITATION.cff`, `zenodo-draft.json` | Citation and draft deposit metadata. Nothing has been uploaded and there is no DOI |
| `SHA256SUMS` | Checksums of the files above (LF line endings) |

From the repository root: `npm ci`, then `npx tsx research/volume-06/run.ts`. The output is identical on every run. In `observed-pvalues.json`: `n` is the sample size, `p` the uncorrected p-value, `w` Cohen's effect size, and `mdeW` the smallest effect detectable with 80% power.

No licence has been chosen yet, so no reuse rights are granted.
