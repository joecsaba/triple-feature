// The play-loop state machine (CLAUDE.md §1), as a pure reducer. This is the
// authoritative behavioral spec ported from the prototype: the UI dispatches
// intents and renders the returned state; it never re-implements the rules.
//
//   show clue 1 & 2 -> guess
//     correct            -> solved on 2 (100)
//     wrong              -> reveal clue 3
//   guess again
//     correct            -> solved on 3 (50)
//     wrong              -> miss (0), answer revealed
//   voluntarily unlock clue 3 before guessing -> caps the round at 50 (phase "three")

import type { Outcome, Phase, Puzzle } from "./types.js";
import { isMatch } from "./matcher.js";

export interface RoundState {
  puzzle: Puzzle;
  phase: Phase;
  outcome: Outcome | null; // set when phase === "done"
  /** clue index visible to the player: 2 while on clues 1-2, 3 once revealed. */
  cluesShown: 2 | 3;
}

export function startRound(puzzle: Puzzle): RoundState {
  return { puzzle, phase: "two", outcome: null, cluesShown: 2 };
}

/** Reveal the third clue voluntarily (caps the round at 50 — same as a wrong 1st guess). */
export function unlockThird(state: RoundState): RoundState {
  if (state.phase !== "two") return state;
  return { ...state, phase: "three", cluesShown: 3 };
}

/** Submit a guess. Returns the next state. Empty guesses are ignored (no-op). */
export function submitGuess(state: RoundState, guess: string): RoundState {
  if (state.phase === "done") return state;
  if (!guess.trim()) return state;

  const correct = isMatch(guess, state.puzzle);

  if (correct) {
    const outcome: Outcome = state.phase === "two" ? "solved_2" : "solved_3";
    return { ...state, phase: "done", outcome, cluesShown: 3 };
  }

  // wrong guess
  if (state.phase === "two") {
    return { ...state, phase: "three", cluesShown: 3 }; // reveal clue 3, guess again
  }
  return { ...state, phase: "done", outcome: "missed", cluesShown: 3 }; // out of guesses
}

/** Give up on the third clue (explicit miss). */
export function giveUp(state: RoundState): RoundState {
  if (state.phase === "done") return state;
  return { ...state, phase: "done", outcome: "missed", cluesShown: 3 };
}

/** Convenience: has the round ended? */
export const isRoundOver = (s: RoundState): boolean => s.phase === "done";
