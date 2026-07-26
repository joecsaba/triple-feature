// Deterministic daily puzzle — no backend needed. Everyone who opens the app on
// the same date gets the same film, because the pick is derived from the date.
// (When Supabase lands, a curated daily_schedule can override this; until then
// this is a real, shared-by-date daily.)
import type { Puzzle } from "../game/types.js";

/** Days since the Unix epoch for a given date (UTC). */
export function dayNumber(date = new Date()): number {
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
}

/** A launch epoch so the puzzle number reads "No. 1, 2, 3..." rather than ~20000. */
const LAUNCH_DAY = dayNumber(new Date(Date.UTC(2026, 6, 1))); // 2026-07-01

/** Human-facing daily number (1-based from launch). */
export const dailyNumber = (date = new Date()): number => dayNumber(date) - LAUNCH_DAY + 1;

/** Pick today's puzzle deterministically from the deck. Same date -> same film. */
export function dailyPuzzle(deck: Puzzle[], date = new Date()): Puzzle {
  if (deck.length === 0) throw new Error("dailyPuzzle: empty deck");
  // Simple hash of the day number spread across the deck (avoids clustering as the
  // day increments by 1 each day — multiply by a large odd constant, then mod).
  const n = dayNumber(date);
  const idx = ((n * 2654435761) % deck.length + deck.length) % deck.length;
  return deck[idx];
}
