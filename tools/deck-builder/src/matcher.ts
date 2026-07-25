// Forgiving answer matcher — ported from the prototype / CLAUDE.md §4.
// normalize: lowercase -> strip punctuation -> strip ONE leading article -> collapse ws.
// Accept if normalized equal OR Levenshtein <= tolerance (1 for <=4 chars, else 2).
// Lives in the deck-builder (not the experiment) because the solver gate needs it
// at build time; the experiment server re-exports it from here.

export const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/\s+/g, " ")
    .trim();

export function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
  return d[m][n];
}

export function isMatch(guess: string, title: string, accepts: string[] = []): boolean {
  const g = norm(guess);
  if (!g) return false;
  const candidates = [title, ...accepts].map(norm);
  return candidates.some((c) => {
    if (g === c) return true;
    const tol = c.length <= 4 ? 1 : 2;
    return lev(g, c) <= tol;
  });
}
