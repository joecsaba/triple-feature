// Seed loader — the quality gate between raw movies.json and the game.
//
// Turns untyped JSON into validated Puzzle[]. It does NOT trust the file: every
// invariant the game logic relies on (exactly 3 clues, 1-2 words each, unique
// ids/titles, non-empty title) is checked here and fails LOUD, so a bad hand-edit
// is caught at load time rather than surfacing as a broken puzzle mid-game.
//
// Pure: takes parsed JSON in, returns Puzzle[] out. The platform-specific bit
// (bundling/reading the file) lives in the app layer and calls loadDeck().

import type { Difficulty, Puzzle } from "../game/types.js";

const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard"];

/** One validation failure, with the offending puzzle identified. */
export interface SeedIssue {
  where: string; // id/title or index
  problem: string;
}

export class SeedValidationError extends Error {
  constructor(public issues: SeedIssue[]) {
    super(
      `Seed deck failed validation (${issues.length} issue${issues.length === 1 ? "" : "s"}):\n` +
        issues.map((i) => `  • [${i.where}] ${i.problem}`).join("\n"),
    );
    this.name = "SeedValidationError";
  }
}

const wordCount = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

// Max words per clue. The deck-builder evolved from strict 1-2 words to short
// phrase-clues ("Royale With Cheese", "Help Is On The Way") after the round-1
// finding that vivid phrases rate best; 5 still blocks an accidental full sentence.
const MAX_CLUE_WORDS = 5;

/** Validate one raw record. Pushes issues; returns a Puzzle if shape is usable. */
function validateOne(raw: unknown, index: number, issues: SeedIssue[]): Puzzle | null {
  if (typeof raw !== "object" || raw === null) {
    issues.push({ where: `#${index}`, problem: "not an object" });
    return null;
  }
  const r = raw as Record<string, unknown>;
  const where = r.title ? String(r.title) : r.id != null ? `id ${r.id}` : `#${index}`;

  if (r.id == null || (typeof r.id !== "number" && typeof r.id !== "string")) {
    issues.push({ where, problem: "missing/invalid id" });
  }
  if (typeof r.title !== "string" || !r.title.trim()) {
    issues.push({ where, problem: "missing/empty title" });
  }
  if (!Array.isArray(r.clues)) {
    issues.push({ where, problem: "clues is not an array" });
    return null;
  }
  if (r.clues.length !== 3) {
    issues.push({ where, problem: `expected 3 clues, got ${r.clues.length}` });
  }
  for (const [i, c] of r.clues.entries()) {
    if (typeof c !== "string" || !c.trim()) {
      issues.push({ where, problem: `clue ${i + 1} is empty/not a string` });
    } else if (wordCount(c) > MAX_CLUE_WORDS) {
      issues.push({ where, problem: `clue ${i + 1} "${c}" is >${MAX_CLUE_WORDS} words` });
    }
  }
  if (r.accepts != null && !Array.isArray(r.accepts)) {
    issues.push({ where, problem: "accepts is present but not an array" });
  }
  if (r.difficulty != null && !DIFFICULTIES.includes(r.difficulty as Difficulty)) {
    issues.push({ where, problem: `invalid difficulty "${String(r.difficulty)}"` });
  }

  // Build the normalized Puzzle even if minor issues exist; the caller decides
  // whether to throw. Only bail when clues are structurally unusable.
  if (r.clues.length !== 3 || r.clues.some((c) => typeof c !== "string")) return null;

  return {
    id: r.id as number | string,
    title: String(r.title ?? "").trim(),
    clues: (r.clues as string[]).map((c) => c.trim()) as [string, string, string],
    accepts: Array.isArray(r.accepts) ? (r.accepts as unknown[]).map(String) : [],
    difficulty: DIFFICULTIES.includes(r.difficulty as Difficulty)
      ? (r.difficulty as Difficulty)
      : undefined,
    // Optional enrichment from the deck-builder (genre hint, oscar flag).
    genre: typeof r.genre === "string" && r.genre.trim() ? r.genre.trim() : undefined,
    oscarWinner: typeof r.oscar_winner === "boolean" ? r.oscar_winner : undefined,
  };
}

/**
 * Validate + normalize parsed seed JSON into Puzzle[].
 * Throws SeedValidationError if any record is malformed or ids/titles collide.
 */
export function loadDeck(raw: unknown): Puzzle[] {
  if (!Array.isArray(raw)) {
    throw new SeedValidationError([{ where: "root", problem: "seed JSON is not an array" }]);
  }

  const issues: SeedIssue[] = [];
  const puzzles: Puzzle[] = [];
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();

  raw.forEach((rec, i) => {
    const p = validateOne(rec, i, issues);
    if (!p) return;
    const idKey = String(p.id);
    if (seenIds.has(idKey)) issues.push({ where: p.title, problem: `duplicate id ${idKey}` });
    seenIds.add(idKey);
    const titleKey = p.title.toLowerCase();
    if (seenTitles.has(titleKey)) issues.push({ where: p.title, problem: "duplicate title" });
    seenTitles.add(titleKey);
    puzzles.push(p);
  });

  if (issues.length) throw new SeedValidationError(issues);
  return puzzles;
}

// ---------------------------------------------------------------------------
// Deck utilities (pure; RNG is injectable so shuffles are testable/deterministic)
// ---------------------------------------------------------------------------

/** Fisher–Yates shuffle. Pass a seeded rng() for reproducible order (tests, daily). */
export function shuffle<T>(arr: readonly T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic PRNG (mulberry32) — for reproducible shuffles from a seed. */
export function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const byId = (deck: Puzzle[], id: number | string): Puzzle | undefined =>
  deck.find((p) => String(p.id) === String(id));

export const byDifficulty = (deck: Puzzle[], d: Difficulty): Puzzle[] =>
  deck.filter((p) => p.difficulty === d);
