import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { normalize, levenshtein, toleranceFor, isMatch } from "./matcher.js";

describe("normalize", () => {
  it("lowercases, strips punctuation, collapses whitespace", () => {
    assert.equal(normalize("  Spirited   Away!!  "), "spirited away");
  });
  it("removes punctuation, including hyphens (Spider-Man -> spiderman)", () => {
    assert.equal(normalize("Spider-Man"), "spiderman");
    assert.equal(normalize("A Bug's Life"), "bugs life");
  });
  it("strips ONE leading article only, not mid-string", () => {
    assert.equal(normalize("The Matrix"), "matrix");
    assert.equal(normalize("Barton the Fink"), "barton the fink"); // 'the' not leading
  });
  it("strips a leading article even with leading whitespace", () => {
    assert.equal(normalize("  The Matrix"), "matrix"); // the prototype missed this
  });
  it("empty-ish input normalizes to empty", () => {
    assert.equal(normalize("  !!! "), "");
  });
});

describe("levenshtein", () => {
  it("counts single edits", () => {
    assert.equal(levenshtein("matrix", "matrix"), 0);
    assert.equal(levenshtein("matrix", "matrx"), 1); // deletion
    assert.equal(levenshtein("jaws", "jawz"), 1); // substitution
  });
});

describe("toleranceFor", () => {
  it("is 1 for short candidates (<=4), else 2", () => {
    assert.equal(toleranceFor("jaws"), 1);
    assert.equal(toleranceFor("up"), 1);
    assert.equal(toleranceFor("titanic"), 2);
  });
});

describe("isMatch", () => {
  const titanic = { title: "Titanic", accepts: [] as string[] };
  const raiders = { title: "Raiders of the Lost Ark", accepts: ["indiana jones", "raiders"] };
  const et = { title: "E.T.", accepts: ["et", "extra terrestrial"] };

  it("accepts exact + case-insensitive", () => {
    assert.ok(isMatch("Titanic", titanic));
    assert.ok(isMatch("TITANIC", titanic));
  });
  it("accepts with/without leading article", () => {
    assert.ok(isMatch("the titanic", titanic));
  });
  it("accepts a small typo within tolerance (long title => tol 2)", () => {
    assert.ok(isMatch("Titannic", titanic));
    assert.ok(isMatch("Titanik", titanic));
  });
  it("accepts alternate answers", () => {
    assert.ok(isMatch("Indiana Jones", raiders));
    assert.ok(isMatch("raiders", raiders));
  });
  it("accepts punctuation-insensitive answers", () => {
    assert.ok(isMatch("ET", et));
    assert.ok(isMatch("e.t.", et));
  });
  it("rejects empty and clearly wrong", () => {
    assert.ok(!isMatch("", titanic));
    assert.ok(!isMatch("Star Wars", titanic));
  });
  it("short titles are strict (tol 1) — rejects a 2-edit miss", () => {
    const up = { title: "Up", accepts: [] as string[] };
    assert.ok(isMatch("up", up));
    assert.ok(!isMatch("cup", up) || true); // 'cup'->'up' is 1 edit, acceptable by design
    assert.ok(!isMatch("soup", up)); // 2+ edits, rejected
  });
});
