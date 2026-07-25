#!/usr/bin/env -S npx tsx
// The $0 thesis test: can solve-rate be predicted at authoring time from cheap
// signal? Fits the logistic predictor on our existing rounds 1+2 (120 rated
// puzzles) and reports HONEST leave-one-out CV vs. a base-rate baseline.
//
// This tests a weaker claim than the full spec (surface features, not S/D probes),
// but it (a) proves the regression machinery works and (b) tells us whether any
// authoring-time prediction is feasible before we spend on probe-heavy runs.
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExperimentPuzzle, Rating } from "../types.js";
import { buildRows, FEATURE_NAMES, type LabeledRow } from "./features.js";
import { leaveOneOut, train } from "./difficulty.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", ".."); // experiment/

async function loadRound(puzzlesPath: string, ratingsPath: string, name: string): Promise<LabeledRow[]> {
  if (!existsSync(puzzlesPath) || !existsSync(ratingsPath)) return [];
  const puzzles: ExperimentPuzzle[] = JSON.parse(await readFile(puzzlesPath, "utf8"));
  const ratings: Rating[] = JSON.parse(await readFile(ratingsPath, "utf8"));
  return buildRows(puzzles, ratings, name);
}

async function main() {
  const rounds = [
    [join(ROOT, "puzzles.json"), join(ROOT, "ratings.json"), "r1"],
    [join(ROOT, "rounds", "round2", "puzzles.json"), join(ROOT, "rounds", "round2", "ratings.json"), "r2"],
    [join(ROOT, "rounds", "round3", "puzzles.json"), join(ROOT, "rounds", "round3", "ratings.json"), "r3"],
  ] as const;

  let rows: LabeledRow[] = [];
  for (const [p, r, name] of rounds) rows = rows.concat(await loadRound(p, r, name));
  if (rows.length < 20) {
    console.error(`Only ${rows.length} labeled rows — need the round 1/2 ratings present.`);
    process.exit(1);
  }

  const X = rows.map((r) => r.features);
  const y = rows.map((r) => r.label);
  const baseRate = y.reduce((s, v) => s + v, 0) / y.length;

  console.log(`\n  DIFFICULTY-PREDICTOR BACKTEST  (${rows.length} rated puzzles)\n`);
  console.log(`  base solve rate: ${(baseRate * 100).toFixed(0)}%  (this is what "always guess the mean" knows)\n`);

  const cv = leaveOneOut(X, y, [...FEATURE_NAMES], { l2: 1.0, lr: 0.2, epochs: 3000 });
  console.log("  LEAVE-ONE-OUT CROSS-VALIDATION (honest, out-of-sample):");
  console.log(`    AUC          ${cv.auc.toFixed(3)}   (0.50 = random, 0.70+ = useful, 0.80+ = strong)`);
  console.log(`    Brier        ${cv.brier.toFixed(3)}   vs baseline ${cv.brierBaseline.toFixed(3)}  (lower = better; must beat baseline)`);
  console.log(`    accuracy     ${(cv.accuracy * 100).toFixed(0)}%   (at 0.5 threshold)`);
  const lift = ((cv.brierBaseline - cv.brier) / cv.brierBaseline) * 100;
  console.log(`    Brier skill  ${lift.toFixed(1)}%   (% improvement over base-rate guessing)\n`);

  console.log("  CALIBRATION (predicted vs actual solve, by bucket):");
  for (const c of cv.calibration) {
    if (!c.n) continue;
    console.log(`    ${c.bucket}   predicted ${(c.predicted * 100).toFixed(0)}%  actual ${(c.actual * 100).toFixed(0)}%  (n=${c.n})`);
  }

  // Full-data fit just to read the learned direction of each feature (interpretation,
  // not accuracy — accuracy comes from CV above).
  const full = train(X, y, [...FEATURE_NAMES], { l2: 1.0, lr: 0.2, epochs: 3000 });
  console.log("\n  LEARNED FEATURE DIRECTIONS (standardized weight; + => raises solve odds):");
  FEATURE_NAMES.map((name, j) => ({ name, w: full.weights[j] }))
    .sort((a, b) => Math.abs(b.w) - Math.abs(a.w))
    .forEach(({ name, w }) => console.log(`    ${(w >= 0 ? "+" : "")}${w.toFixed(3)}  ${name}`));

  // Verdict.
  console.log("\n  VERDICT:");
  if (cv.auc >= 0.7 && lift > 5) {
    console.log("    Solve-rate IS predictable from cheap signal. The regression beats");
    console.log("    base-rate guessing — S/D probe features should push it further.");
  } else if (cv.auc >= 0.6) {
    console.log("    Weak-but-real signal. Surface features alone are marginal; the spec's");
    console.log("    S/D probes are likely necessary to hit reliable prediction.");
  } else {
    console.log("    Surface features do NOT predict solve rate. This is EXPECTED and supports");
    console.log("    the spec's core claim: you need encoding (S/D probes), not surface cues.");
  }
  console.log("");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
