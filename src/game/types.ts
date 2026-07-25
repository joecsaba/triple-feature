// Core game types. Pure data shapes shared by logic, UI, and the data layer.
// UI never redefines these; the seed loader and Supabase client map into them.

export type Difficulty = "easy" | "medium" | "hard";

/** A puzzle as the game plays it (app-facing shape; matches movies.json). */
export interface Puzzle {
  id: number | string;
  title: string;
  clues: [string, string, string]; // ordered weakest -> strongest
  accepts: string[]; // alternate acceptable answers
  difficulty?: Difficulty;
  /** Player-facing genre label, e.g. "Animated Family Movie". Shown as a framing
   *  hint ("Name this ...") — our round-3 test found it aids solving/enjoyment. */
  genre?: string;
  /** True if the film won at least one Academy Award (for future filtering/badges). */
  oscarWinner?: boolean;
}

/** Which clue the player solved on, or a miss. Drives scoring + share cards. */
export type Outcome = "solved_2" | "solved_3" | "missed";

/** The phase of a single round's guessing. */
export type Phase = "two" | "three" | "done";

/** Mutable per-session play state (score, streak, tallies). */
export interface SessionStats {
  score: number;
  onTwo: number;
  onThree: number;
  missed: number;
  streak: number;
  bestStreak: number;
}

export const emptyStats = (): SessionStats => ({
  score: 0,
  onTwo: 0,
  onThree: 0,
  missed: 0,
  streak: 0,
  bestStreak: 0,
});
