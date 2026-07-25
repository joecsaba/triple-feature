// Experiment-specific types.

/** A generated puzzle under one secret strategy. Server-side full record. */
export interface ExperimentPuzzle {
  id: string; // e.g. "p042"
  title: string; // the answer — server-only, sent to client only on round end
  accepts: string[]; // alternate answers for the forgiving matcher
  clues: [string, string, string];
  strategyId: string; // SECRET — never sent to the client
  notes: string; // model rationale (analysis aid)
  genre?: string; // human-facing genre label, e.g. "Animated Family Movie"
  showGenre?: boolean; // if true, the genre hint is shown to the player (A/B variable)
}

/** What the client may see before solving — NO title, NO strategy. */
export interface BlindPuzzle {
  id: string;
  clues: [string, string, string];
  genre?: string; // present ONLY when showGenre was true for this puzzle
}

// Tags rebuilt around the failure/success modes the first round surfaced — the
// "why" behind a score. NEGATIVE tags capture concrete clue defects (not just
// "too hard"); POSITIVE tags capture craft. At least one tag is required when a
// puzzle is rated 1-2 stars (see server validation), so the why-channel can't come
// back empty like it did in round 1.
export type Tag =
  // negatives — what made the CLUE bad
  | "too_obvious" // gave the film away / no challenge
  | "generic" // bland descriptors that fit any film
  | "doesnt_relate" // the three clues feel unconnected / scattershot
  | "makes_no_sense" // wrong, confusing, or doesn't match the film
  | "obscure" // unfair-hard / nobody could get this
  // context — about the PLAYER, not the clue (the confound fix: lets analysis
  // discount low scores where the miss was lack-of-familiarity, not a bad clue)
  | "didnt_know" // didn't know / never saw the movie
  // positives — what made the clue good
  | "clever" // nicely oblique, a satisfying "aha"
  | "vivid"; // concrete and evocative phrasing

export const NEGATIVE_TAGS: Tag[] = [
  "too_obvious",
  "generic",
  "doesnt_relate",
  "makes_no_sense",
  "obscure",
];
export const CONTEXT_TAGS: Tag[] = ["didnt_know"];
export const POSITIVE_TAGS: Tag[] = ["clever", "vivid"];
export const ALL_TAGS: Tag[] = [...NEGATIVE_TAGS, ...CONTEXT_TAGS, ...POSITIVE_TAGS];
// What satisfies the "low score needs a reason" rule — a clue defect OR "didn't
// know it" (which explains the low score without blaming the clue).
export const REASON_TAGS: Tag[] = [...NEGATIVE_TAGS, ...CONTEXT_TAGS];

export type Outcome = "solved_2" | "solved_3" | "missed";

/** One rating record, persisted server-side. */
export interface Rating {
  puzzleId: string;
  stars: number; // 1-5
  tags: Tag[];
  outcome: Outcome;
  ts: number; // epoch ms, stamped by the server
}
