import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dayNumber, dailyNumber, dailyPuzzle } from "./daily.js";
import type { Puzzle } from "../game/types.js";

const deck: Puzzle[] = Array.from({ length: 100 }, (_, i) => ({
  id: i + 1,
  title: `Film ${i + 1}`,
  clues: ["a", "b", "c"] as [string, string, string],
  accepts: [],
}));

describe("daily", () => {
  it("is stable for the same date", () => {
    const d = new Date(Date.UTC(2026, 6, 25));
    assert.equal(dailyPuzzle(deck, d).id, dailyPuzzle(deck, d).id);
  });
  it("differs across consecutive days (no clustering)", () => {
    const a = dailyPuzzle(deck, new Date(Date.UTC(2026, 6, 25))).id;
    const b = dailyPuzzle(deck, new Date(Date.UTC(2026, 6, 26))).id;
    const c = dailyPuzzle(deck, new Date(Date.UTC(2026, 6, 27))).id;
    assert.notEqual(a, b);
    assert.notEqual(b, c);
  });
  it("dailyNumber increments by one per day and is 1-based at launch", () => {
    const launch = new Date(Date.UTC(2026, 6, 1));
    assert.equal(dailyNumber(launch), 1);
    assert.equal(dailyNumber(new Date(Date.UTC(2026, 6, 2))), 2);
  });
  it("dayNumber ignores time-of-day (UTC date only)", () => {
    assert.equal(
      dayNumber(new Date(Date.UTC(2026, 6, 25, 3, 0))),
      dayNumber(new Date(Date.UTC(2026, 6, 25, 23, 59))),
    );
  });
  it("covers a good spread of the deck over a month", () => {
    const seen = new Set<number | string>();
    for (let d = 1; d <= 28; d++) seen.add(dailyPuzzle(deck, new Date(Date.UTC(2026, 6, d))).id);
    assert.ok(seen.size >= 20, `expected variety, got ${seen.size} distinct in 28 days`);
  });
});
