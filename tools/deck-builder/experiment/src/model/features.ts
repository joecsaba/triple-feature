// Cheap, $0-derivable features from an already-rated puzzle + its rating.
// These are SURFACE features (no probes yet) — enough to test whether solve-rate
// is predictable at all, and to stand up the regression that S/D probes plug into
// later. Each feature is documented with its hypothesis.
import type { ExperimentPuzzle, Rating } from "../types.js";

export interface LabeledRow {
  features: number[];
  label: number; // 1 = solved (on clue 2 or 3), 0 = missed
  stars: number;
  meta: { title: string; strategyId: string; round: string };
}

// Strategy families collapsed to interpretable booleans (avoids 22 sparse dummies).
const CONNECTED = new Set(["S01", "S07", "S21", "S22"]); // tight + paraphrase (+calibrated)
const DISCONNECTED = new Set(["S02", "S03", "S05"]); // unrelated / object-grab-bag
const CALIBRATED = new Set(["S21", "S22"]);

// Rough genre concreteness tier from round-3 labels (others = unknown/medium).
function genreConcreteness(genre?: string): number {
  if (!genre) return 0.5;
  const g = genre.toLowerCase();
  if (g.includes("animated")) return 1.0;
  if (g.includes("action") || g.includes("comedy") || g.includes("horror")) return 0.7;
  if (g.includes("drama")) return 0.2;
  return 0.5;
}

export const FEATURE_NAMES = [
  "connected", // clues cohere (hypothesis: +solve, +rating)
  "disconnected", // grab-bag (hypothesis: -solve)
  "calibrated", // round-3 difficulty-tuned strategies
  "showGenre", // genre hint shown (hypothesis: +solve)
  "genreConcrete", // concrete-imagery genre (hypothesis: +solve)
  "avgWordsPerClue", // terse vs descriptive phrasing
  "avgCharsPerClue", // proxy for specificity of phrasing
  "maxWordsClue", // longest clue (very long = maybe over-specific)
];

export function extractFeatures(p: ExperimentPuzzle): number[] {
  const words = p.clues.map((c) => c.trim().split(/\s+/).length);
  const chars = p.clues.map((c) => c.length);
  return [
    CONNECTED.has(p.strategyId) ? 1 : 0,
    DISCONNECTED.has(p.strategyId) ? 1 : 0,
    CALIBRATED.has(p.strategyId) ? 1 : 0,
    p.showGenre ? 1 : 0,
    genreConcreteness(p.genre),
    words.reduce((s, w) => s + w, 0) / 3,
    chars.reduce((s, c) => s + c, 0) / 3,
    Math.max(...words),
  ];
}

export function buildRows(
  puzzles: ExperimentPuzzle[],
  ratings: Rating[],
  round: string,
): LabeledRow[] {
  const byId = new Map(puzzles.map((p) => [p.id, p]));
  const rows: LabeledRow[] = [];
  for (const r of ratings) {
    const p = byId.get(r.puzzleId);
    if (!p) continue;
    rows.push({
      features: extractFeatures(p),
      label: r.outcome === "missed" ? 0 : 1,
      stars: r.stars,
      meta: { title: p.title, strategyId: p.strategyId, round },
    });
  }
  return rows;
}
