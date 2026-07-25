// Clue display formatting. The model is asked to return Title Case, but it
// drifts (SKETCHBOOK / baby monitor / White Rabbit), so we normalize in code too.
// House style matches the seed deck: Title Case, one space between words.

/**
 * Title-case a single clue while preserving tokens we must not mangle:
 *   - mixed-case brand/names: "FedEx", "WALL-E", "iPhone"  -> left as-is
 *   - short all-caps acronyms (<=3 chars): "BB", "DNA", "FBI" -> left as-is
 *   - everything else (all-lower / long all-caps): "sketchbook"/"SKETCHBOOK" -> "Sketchbook"
 * Hyphenated parts are title-cased independently ("upside-down" -> "Upside-Down").
 */
export function titleCaseClue(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map(titleCaseToken)
    .join(" ");
}

function titleCaseToken(tok: string): string {
  if (!tok) return tok;
  // Already mixed-case (has an internal capital after a lowercase): a real name.
  if (/[a-z]/.test(tok) && /[A-Z]/.test(tok.slice(1))) return tok;
  // Short all-caps acronym: keep it.
  if (tok.length <= 3 && tok === tok.toUpperCase() && /[A-Z]/.test(tok)) return tok;
  // Stylized hyphenated name with a single-letter part: WALL-E, E-V-A. Leave as-is.
  if (tok.includes("-") && tok.split("-").some((p) => p.length === 1 && /[A-Za-z]/.test(p)))
    return tok;
  // Title-case each hyphen-separated part.
  return tok
    .split("-")
    .map((p) => (p ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p))
    .join("-");
}
