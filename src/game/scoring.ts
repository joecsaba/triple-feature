// Scoring rules — the ONE place scoring values live (CLAUDE.md §1, §9).
// Pure and deterministic. UI never hardcodes these numbers.
//
// The core loop (CLAUDE.md §1):
//   correct on clue 1+2  -> 100 pts (+ streak bonus)
//   correct on clue 3    ->  50 pts (+ streak bonus)
//   miss                 ->   0 pts, streak resets
//   voluntarily unlocking clue 3 caps the round at 50 (same path as a wrong 1st guess)
//
// Streak bonus: +10 per consecutive solved round. Resolved decision (see the
// prototype `award`): the bonus is (streak-1)*10 on each solve — i.e. the FIRST
// solve of a run adds +0 bonus, the 2nd +10, the 3rd +20... The streak counter
// still increments to 1 on that first solve; the bonus just trails by one so a
// lone solve isn't "on a streak" yet.

import type { Outcome, SessionStats } from "./types.js";

export const SCORING = {
  POINTS_ON_TWO: 100,
  POINTS_ON_THREE: 50,
  POINTS_ON_MISS: 0,
  STREAK_BONUS_PER: 10,
} as const;

/** Base points for an outcome, before any streak bonus. */
export function basePoints(outcome: Outcome): number {
  switch (outcome) {
    case "solved_2":
      return SCORING.POINTS_ON_TWO;
    case "solved_3":
      return SCORING.POINTS_ON_THREE;
    case "missed":
      return SCORING.POINTS_ON_MISS;
  }
}

/** The streak bonus applied on a solve given the streak AFTER incrementing it. */
export function streakBonus(streakAfterSolve: number): number {
  return Math.max(0, streakAfterSolve - 1) * SCORING.STREAK_BONUS_PER;
}

/** Total points awarded for a round (base + streak bonus). `prevStreak` is the
 *  streak going INTO this round. Returns the award and the resulting streak. */
export function awardRound(
  outcome: Outcome,
  prevStreak: number,
): { points: number; newStreak: number; bonus: number } {
  if (outcome === "missed") {
    return { points: 0, newStreak: 0, bonus: 0 };
  }
  const newStreak = prevStreak + 1;
  const bonus = streakBonus(newStreak);
  return { points: basePoints(outcome) + bonus, newStreak, bonus };
}

/** Apply a round outcome to session stats, returning a NEW stats object (pure). */
export function applyOutcome(stats: SessionStats, outcome: Outcome): SessionStats {
  const { points, newStreak } = awardRound(outcome, stats.streak);
  return {
    score: stats.score + points,
    onTwo: stats.onTwo + (outcome === "solved_2" ? 1 : 0),
    onThree: stats.onThree + (outcome === "solved_3" ? 1 : 0),
    missed: stats.missed + (outcome === "missed" ? 1 : 0),
    streak: newStreak,
    bestStreak: Math.max(stats.bestStreak, newStreak),
  };
}
