// Calibrated difficulty predictor (Stage 5.2 of the build spec).
//
// A from-scratch, dependency-free L2-regularized logistic regression. It predicts
// P(solve) for a puzzle from a feature vector. The spec's eventual features are
// S/D probe scores + simulated-play ranks; this module is feature-agnostic so those
// plug in later. Standardizes inputs, trains by gradient descent, and ships with
// leave-one-out cross-validation so we never report in-sample (optimistic) accuracy.
//
// Honesty note: with ~120 labeled points this is a SMALL model. It reports its own
// CV metrics + a baseline so we can see whether it actually beats "guess the mean".

export interface LogisticModel {
  weights: number[]; // one per feature (standardized space)
  bias: number;
  mean: number[]; // feature means used to standardize
  std: number[]; // feature stds used to standardize
  featureNames: string[];
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

function columnStats(X: number[][]): { mean: number[]; std: number[] } {
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const mean = Array(d).fill(0);
  const std = Array(d).fill(0);
  for (const row of X) for (let j = 0; j < d; j++) mean[j] += row[j];
  for (let j = 0; j < d; j++) mean[j] /= n || 1;
  for (const row of X) for (let j = 0; j < d; j++) std[j] += (row[j] - mean[j]) ** 2;
  for (let j = 0; j < d; j++) std[j] = Math.sqrt(std[j] / (n || 1)) || 1; // guard zero-variance
  return { mean, std };
}

const standardizeRow = (row: number[], mean: number[], std: number[]): number[] =>
  row.map((v, j) => (v - mean[j]) / std[j]);

export interface TrainOpts {
  l2?: number; // ridge strength
  lr?: number; // learning rate
  epochs?: number;
}

/** Train logistic regression on X (raw features) -> y (0/1). */
export function train(
  X: number[][],
  y: number[],
  featureNames: string[],
  opts: TrainOpts = {},
): LogisticModel {
  const { l2 = 1.0, lr = 0.1, epochs = 2000 } = opts;
  const n = X.length;
  const d = X[0]?.length ?? 0;
  const { mean, std } = columnStats(X);
  const Xs = X.map((row) => standardizeRow(row, mean, std));

  let weights = Array(d).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch++) {
    const gradW = Array(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const p = sigmoid(Xs[i].reduce((s, v, j) => s + v * weights[j], bias));
      const err = p - y[i];
      for (let j = 0; j < d; j++) gradW[j] += err * Xs[i][j];
      gradB += err;
    }
    for (let j = 0; j < d; j++) {
      gradW[j] = gradW[j] / n + l2 * weights[j]; // L2 (bias unregularized)
      weights[j] -= lr * gradW[j];
    }
    bias -= lr * (gradB / n);
  }
  return { weights, bias, mean, std, featureNames };
}

/** Predict P(solve) for a single RAW feature row. */
export function predict(model: LogisticModel, rawRow: number[]): number {
  const xs = standardizeRow(rawRow, model.mean, model.std);
  return sigmoid(xs.reduce((s, v, j) => s + v * model.weights[j], model.bias));
}

export interface CVResult {
  n: number;
  auc: number; // ranking quality, 0.5 = random
  brier: number; // mean squared error of probabilities (lower better)
  brierBaseline: number; // Brier of always-predict-base-rate
  accuracy: number; // at 0.5 threshold
  baseRate: number; // fraction solved
  calibration: { bucket: string; predicted: number; actual: number; n: number }[];
}

/** Area under ROC via the rank-sum (Mann-Whitney) identity. */
export function auc(scores: number[], labels: number[]): number {
  const pos = scores.filter((_, i) => labels[i] === 1);
  const neg = scores.filter((_, i) => labels[i] === 0);
  if (!pos.length || !neg.length) return 0.5;
  let wins = 0;
  for (const p of pos) for (const ng of neg) wins += p > ng ? 1 : p === ng ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}

/** Leave-one-out CV — the honest metric for a small dataset. */
export function leaveOneOut(
  X: number[][],
  y: number[],
  featureNames: string[],
  opts: TrainOpts = {},
): CVResult {
  const n = X.length;
  const preds: number[] = [];
  for (let i = 0; i < n; i++) {
    const Xtr = X.filter((_, k) => k !== i);
    const ytr = y.filter((_, k) => k !== i);
    const m = train(Xtr, ytr, featureNames, opts);
    preds.push(predict(m, X[i]));
  }
  const baseRate = y.reduce((s, v) => s + v, 0) / n;
  const brier = preds.reduce((s, p, i) => s + (p - y[i]) ** 2, 0) / n;
  const brierBaseline = y.reduce((s, v) => s + (baseRate - v) ** 2, 0) / n;
  const accuracy = preds.reduce((s, p, i) => s + ((p >= 0.5 ? 1 : 0) === y[i] ? 1 : 0), 0) / n;

  // Reliability curve in 4 buckets.
  const buckets = [
    [0, 0.25],
    [0.25, 0.5],
    [0.5, 0.75],
    [0.75, 1.01],
  ];
  const calibration = buckets.map(([lo, hi]) => {
    const idx = preds.map((p, i) => [p, i] as const).filter(([p]) => p >= lo && p < hi);
    const m = idx.length;
    const predicted = m ? idx.reduce((s, [p]) => s + p, 0) / m : 0;
    const actual = m ? idx.reduce((s, [, i]) => s + y[i], 0) / m : 0;
    return { bucket: `${lo.toFixed(2)}-${hi >= 1 ? "1.00" : hi.toFixed(2)}`, predicted, actual, n: m };
  });

  return { n, auc: auc(preds, y), brier, brierBaseline, accuracy, baseRate, calibration };
}
