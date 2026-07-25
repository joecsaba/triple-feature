import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  loadDeck,
  SeedValidationError,
  shuffle,
  seededRng,
  byId,
  byDifficulty,
} from "./seed.js";

const good = [
  { id: 1, title: "Jaws", clues: ["Mayor", "Barrels", "Chum"], accepts: [], difficulty: "medium" },
  { id: 2, title: "The Matrix", clues: ["Rabbit", "Telephone", "Sunglasses"], accepts: ["matrix"] },
];

describe("loadDeck: valid data", () => {
  it("normalizes into Puzzle[]", () => {
    const deck = loadDeck(good);
    assert.equal(deck.length, 2);
    assert.deepEqual(deck[0].clues, ["Mayor", "Barrels", "Chum"]);
    assert.equal(deck[1].accepts[0], "matrix");
  });
  it("defaults missing accepts to [] and trims clues", () => {
    const deck = loadDeck([{ id: 3, title: "Up", clues: [" Balloons ", "Squirrel", "Grape Soda"] }]);
    assert.deepEqual(deck[0].accepts, []);
    assert.equal(deck[0].clues[0], "Balloons");
  });
  it("keeps difficulty when valid, leaves it undefined when absent", () => {
    const deck = loadDeck([
      { id: 4, title: "A", clues: ["x", "y", "z"], difficulty: "hard" },
      { id: 6, title: "C", clues: ["x", "y", "z"] },
    ]);
    assert.equal(deck[0].difficulty, "hard");
    assert.equal(deck[1].difficulty, undefined);
  });
  it("carries genre + oscar_winner through (from the enriched deck-builder output)", () => {
    const deck = loadDeck([
      { id: 7, title: "Toy Story", clues: ["Baby Head", "Mutant Toys", "The Claw"], genre: "Animated Family Movie", oscar_winner: true },
      { id: 8, title: "Plain", clues: ["a", "b", "c"] },
    ]);
    assert.equal(deck[0].genre, "Animated Family Movie");
    assert.equal(deck[0].oscarWinner, true);
    assert.equal(deck[1].genre, undefined);
    assert.equal(deck[1].oscarWinner, undefined);
  });
});

describe("loadDeck: rejects bad data (fails loud)", () => {
  const expectThrow = (raw: unknown, needle: string) => {
    assert.throws(
      () => loadDeck(raw),
      (e: unknown) => e instanceof SeedValidationError && e.message.includes(needle),
    );
  };
  it("throws when not an array", () => expectThrow({}, "not an array"));
  it("throws on wrong clue count", () =>
    expectThrow([{ id: 1, title: "X", clues: ["a", "b"] }], "expected 3 clues"));
  it("allows short phrase-clues (<=4 words)", () => {
    const deck = loadDeck([{ id: 1, title: "Pulp Fiction", clues: ["Royale With Cheese", "Briefcase", "Adrenaline"] }]);
    assert.equal(deck[0].clues[0], "Royale With Cheese");
  });
  it("throws on a clue longer than 5 words (a sentence)", () =>
    expectThrow([{ id: 1, title: "X", clues: ["one two three four five six", "b", "c"] }], ">5 words"));
  it("throws on empty title", () =>
    expectThrow([{ id: 1, title: "  ", clues: ["a", "b", "c"] }], "empty title"));
  it("throws on duplicate ids", () =>
    expectThrow(
      [
        { id: 1, title: "X", clues: ["a", "b", "c"] },
        { id: 1, title: "Y", clues: ["a", "b", "c"] },
      ],
      "duplicate id",
    ));
  it("throws on duplicate titles (case-insensitive)", () =>
    expectThrow(
      [
        { id: 1, title: "Jaws", clues: ["a", "b", "c"] },
        { id: 2, title: "JAWS", clues: ["a", "b", "c"] },
      ],
      "duplicate title",
    ));
  it("throws on invalid difficulty", () =>
    expectThrow([{ id: 1, title: "X", clues: ["a", "b", "c"], difficulty: "banana" }], "invalid difficulty"));
  it("collects multiple issues in one error", () => {
    try {
      loadDeck([{ id: 1, title: "", clues: ["a", "b"] }]);
      assert.fail("should have thrown");
    } catch (e) {
      assert.ok(e instanceof SeedValidationError);
      assert.ok(e.issues.length >= 2);
    }
  });
});

describe("deck utilities", () => {
  it("shuffle is a permutation (same members)", () => {
    const src = Array.from({ length: 20 }, (_, i) => i);
    const out = shuffle(src, seededRng(42));
    assert.deepEqual([...out].sort((a, b) => a - b), src);
  });
  it("shuffle is deterministic under a seed, and does not mutate input", () => {
    const src = Array.from({ length: 20 }, (_, i) => i);
    const a = shuffle(src, seededRng(7));
    const b = shuffle(src, seededRng(7));
    assert.deepEqual(a, b);
    assert.deepEqual(src, Array.from({ length: 20 }, (_, i) => i)); // unchanged
  });
  it("byId and byDifficulty select correctly", () => {
    const deck = loadDeck(good);
    assert.equal(byId(deck, 2)?.title, "The Matrix");
    assert.equal(byId(deck, "2")?.title, "The Matrix"); // string/number tolerant
    assert.equal(byId(deck, 99), undefined);
    assert.equal(byDifficulty(deck, "medium").length, 1);
  });
});

describe("the REAL seed deck (movies.json) passes validation", () => {
  it("loads all 100 puzzles with zero issues", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const raw = JSON.parse(readFileSync(join(here, "..", "..", "movies.json"), "utf8"));
    const deck = loadDeck(raw); // throws if the shipped data is ever invalid
    assert.equal(deck.length, 100);
    assert.ok(deck.every((p) => p.clues.length === 3));
    assert.ok(deck.every((p) => p.title.length > 0));
  });
});
