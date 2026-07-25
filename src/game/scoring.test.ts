import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { basePoints, streakBonus, awardRound, applyOutcome, SCORING } from "./scoring.js";
import { emptyStats } from "./types.js";

describe("basePoints", () => {
  it("matches the spec values", () => {
    assert.equal(basePoints("solved_2"), 100);
    assert.equal(basePoints("solved_3"), 50);
    assert.equal(basePoints("missed"), 0);
  });
});

describe("streakBonus", () => {
  it("trails by one: first solve +0, then +10 per consecutive", () => {
    assert.equal(streakBonus(1), 0);
    assert.equal(streakBonus(2), 10);
    assert.equal(streakBonus(3), 20);
  });
});

describe("awardRound", () => {
  it("first solve of a run: base only, streak -> 1", () => {
    assert.deepEqual(awardRound("solved_2", 0), { points: 100, newStreak: 1, bonus: 0 });
  });
  it("second consecutive solve adds +10 bonus", () => {
    assert.deepEqual(awardRound("solved_2", 1), { points: 110, newStreak: 2, bonus: 10 });
  });
  it("solved on 3 with a streak", () => {
    assert.deepEqual(awardRound("solved_3", 2), { points: 50 + 20, newStreak: 3, bonus: 20 });
  });
  it("miss resets streak, zero points", () => {
    assert.deepEqual(awardRound("missed", 5), { points: 0, newStreak: 0, bonus: 0 });
  });
});

describe("applyOutcome", () => {
  it("accumulates a small session correctly", () => {
    let s = emptyStats();
    s = applyOutcome(s, "solved_2"); // +100, streak 1
    s = applyOutcome(s, "solved_3"); // +50+10, streak 2
    s = applyOutcome(s, "missed"); //   +0, streak 0
    s = applyOutcome(s, "solved_2"); // +100, streak 1
    assert.equal(s.score, 100 + 60 + 0 + 100);
    assert.equal(s.onTwo, 2);
    assert.equal(s.onThree, 1);
    assert.equal(s.missed, 1);
    assert.equal(s.streak, 1);
    assert.equal(s.bestStreak, 2);
  });
  it("is pure — does not mutate input", () => {
    const s = emptyStats();
    const frozen = JSON.stringify(s);
    applyOutcome(s, "solved_2");
    assert.equal(JSON.stringify(s), frozen);
  });
  it("streak bonus per is the configured value", () => {
    assert.equal(SCORING.STREAK_BONUS_PER, 10);
  });
});
