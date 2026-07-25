import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { startRound, submitGuess, unlockThird, giveUp, isRoundOver } from "./round.js";
import type { Puzzle } from "./types.js";

const ghostbusters: Puzzle = {
  id: 17,
  title: "Ghostbusters",
  clues: ["Library", "Twinkie", "Marshmallow"],
  accepts: [],
};

describe("round: solve on clue 2", () => {
  it("correct first guess ends the round as solved_2", () => {
    const s = submitGuess(startRound(ghostbusters), "Ghostbusters");
    assert.equal(s.phase, "done");
    assert.equal(s.outcome, "solved_2");
    assert.ok(isRoundOver(s));
  });
});

describe("round: wrong then right = solve on clue 3", () => {
  it("wrong first guess reveals clue 3, then correct = solved_3", () => {
    let s = startRound(ghostbusters);
    s = submitGuess(s, "Poltergeist"); // wrong
    assert.equal(s.phase, "three");
    assert.equal(s.cluesShown, 3);
    assert.equal(s.outcome, null);
    s = submitGuess(s, "ghostbusters"); // right (fuzzy/case)
    assert.equal(s.phase, "done");
    assert.equal(s.outcome, "solved_3");
  });
});

describe("round: two wrong = miss", () => {
  it("wrong twice ends as missed", () => {
    let s = startRound(ghostbusters);
    s = submitGuess(s, "Beetlejuice"); // wrong -> reveal 3
    s = submitGuess(s, "Casper"); // wrong -> miss
    assert.equal(s.phase, "done");
    assert.equal(s.outcome, "missed");
  });
});

describe("round: voluntary unlock caps at clue 3", () => {
  it("unlockThird moves to phase three; a later correct guess is solved_3", () => {
    let s = unlockThird(startRound(ghostbusters));
    assert.equal(s.phase, "three");
    assert.equal(s.cluesShown, 3);
    s = submitGuess(s, "Ghostbusters");
    assert.equal(s.outcome, "solved_3"); // capped — not solved_2 even though first guess
  });
  it("unlockThird is a no-op once past phase two", () => {
    let s = submitGuess(startRound(ghostbusters), "wrong"); // now phase three
    const t = unlockThird(s);
    assert.deepEqual(t, s);
  });
});

describe("round: edge cases", () => {
  it("empty guess is ignored (no phase change)", () => {
    const s = startRound(ghostbusters);
    assert.deepEqual(submitGuess(s, "   "), s);
  });
  it("guessing after done is a no-op", () => {
    const done = submitGuess(startRound(ghostbusters), "Ghostbusters");
    assert.deepEqual(submitGuess(done, "anything"), done);
  });
  it("giveUp ends as missed", () => {
    const s = giveUp(startRound(ghostbusters));
    assert.equal(s.outcome, "missed");
  });
  it("reducers are pure — input state unchanged", () => {
    const s = startRound(ghostbusters);
    const frozen = JSON.stringify(s);
    submitGuess(s, "Ghostbusters");
    unlockThird(s);
    assert.equal(JSON.stringify(s), frozen);
  });
});
