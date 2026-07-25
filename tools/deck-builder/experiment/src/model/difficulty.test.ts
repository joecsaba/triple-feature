#!/usr/bin/env -S npx tsx
// Validates the regression math on SYNTHETIC data where we know the truth, so the
// backtest's verdict can be trusted. (No API, deterministic.)
import { train, predict, auc, leaveOneOut } from "./difficulty.js";

let pass = 0, fail = 0;
const ok = (label: string, cond: boolean) => { cond ? pass++ : (fail++, console.error(`  ✗ ${label}`)); };
const approx = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;

// 1. Separable data: feature 0 perfectly determines label -> model learns it.
{
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < 100; i++) {
    const x = i < 50 ? -2 + Math.random() * 0.5 : 2 + Math.random() * 0.5;
    X.push([x, Math.random()]); // 2nd feature is noise
    y.push(i < 50 ? 0 : 1);
  }
  const m = train(X, y, ["signal", "noise"], { epochs: 2000, lr: 0.3, l2: 0.01 });
  ok("learns: low signal -> low p", predict(m, [-2, 0.5]) < 0.2);
  ok("learns: high signal -> high p", predict(m, [2, 0.5]) > 0.8);
  ok("signal weight >> noise weight", Math.abs(m.weights[0]) > Math.abs(m.weights[1]) * 2);
}

// 2. AUC sanity.
ok("auc perfect ranking = 1", approx(auc([0.1, 0.4, 0.6, 0.9], [0, 0, 1, 1]), 1));
ok("auc reversed = 0", approx(auc([0.9, 0.6, 0.4, 0.1], [0, 0, 1, 1]), 0));
ok("auc tie = 0.5", approx(auc([0.5, 0.5], [0, 1]), 0.5));

// 3. Pure noise: LOO AUC near 0.5, and Brier shouldn't beat baseline much.
{
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < 80; i++) { X.push([Math.random(), Math.random()]); y.push(Math.random() < 0.5 ? 1 : 0); }
  const cv = leaveOneOut(X, y, ["a", "b"], { epochs: 800, lr: 0.2, l2: 1.0 });
  ok("noise: LOO AUC ~0.5", cv.auc > 0.3 && cv.auc < 0.7);
  ok("noise: doesn't crush baseline", cv.brier >= cv.brierBaseline - 0.05);
}

// 4. Real signal survives LOO.
{
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < 80; i++) {
    const x = Math.random() * 4 - 2;
    X.push([x]);
    y.push(1 / (1 + Math.exp(-x)) > Math.random() ? 1 : 0); // true logistic
  }
  const cv = leaveOneOut(X, y, ["x"], { epochs: 1500, lr: 0.3, l2: 0.1 });
  ok("signal: LOO AUC > 0.7", cv.auc > 0.7);
  ok("signal: beats baseline Brier", cv.brier < cv.brierBaseline);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
