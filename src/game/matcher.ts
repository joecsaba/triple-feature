// Forgiving answer matcher (CLAUDE.md §4). Ported verbatim in behavior from the
// prototype's isMatch/norm/lev so near-misses and spelling don't punish players.
// Pure and deterministic; the ONE matcher — UI and server both call this.
//
//   normalize(s): lowercase -> strip punctuation -> strip ONE leading article
//                 (the/a/an) -> collapse whitespace -> trim.
//   accept if normalized equal, OR Levenshtein distance <= tolerance
//                 (tolerance 1 for candidates <= 4 chars, else 2),
//   compared against `title` + every entry in `accepts`.

import type { Puzzle } from "./types.js";

/** Normalize a guess/answer for comparison.
 *  Order matters: we trim FIRST so a leading-space guess like " the matrix"
 *  still gets its article stripped (the prototype missed this edge). Punctuation
 *  is removed (so "Spider-Man" -> "spiderman"); the forgiving Levenshtein step
 *  then still matches a spaced guess like "spider man". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Levenshtein edit distance. */
export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return d[m][n];
}

/** Tolerance for a given normalized candidate length. */
export function toleranceFor(candidate: string): number {
  return candidate.length <= 4 ? 1 : 2;
}

/** Does `guess` acceptably match this puzzle's title or any accepted answer? */
export function isMatch(guess: string, puzzle: Pick<Puzzle, "title" | "accepts">): boolean {
  const g = normalize(guess);
  if (!g) return false;
  const candidates = [puzzle.title, ...(puzzle.accepts ?? [])].map(normalize);
  return candidates.some((c) => g === c || levenshtein(g, c) <= toleranceFor(c));
}
