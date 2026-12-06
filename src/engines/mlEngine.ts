import type {
  MarketDataset,
  MlConfig,
  MlModelMetrics,
  MlRunResult,
  PcaPoint3D,
  PcaProjectionResult,
  SecuritySeries,
} from '../types/quant.ts';
import { createRng, mean, solveLinearSystem, stdDev } from './mathUtils.ts';

interface TabularDataset {
  featureNames: string[];
  X: number[][];
  y: number[];
  dates: string[];
  missingHandled: number;
  latestFeatures: number[];
}

function computeRsi(closes: number[], idx: number, period = 14): number {
  if (idx < period) return 50;
  let gains = 0;
  let losses = 0;
  for (let k = idx - period + 1; k <= idx; k++) {
    const diff = closes[k] - closes[k - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses < 1e-12) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

/**
 * Constructs lagged, momentum, volatility, and technical features WITHOUT future data leakage.
 */
function buildTimeSeriesFeatures(
  security: SecuritySeries,
  task: MlConfig['task'],
  horizonDays: number
): TabularDataset {
  const bars = security.bars;
  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume || 1);
  const logRet = [0, ...security.logReturns];
  const n = closes.length;
  const lookback = 63;
  let missingHandled = 0;

  const featureNames = [
    'Lag_1d_Return',
    'Lag_5d_Return',
    'Lag_21d_Return',
    'Price_vs_SMA10',
    'Price_vs_SMA21',
    'Price_vs_SMA63',
    'Realized_Vol_10d',
    'Realized_Vol_21d',
    'Vol_Ratio_10_21',
    'RSI_14',
    'Volume_Z21',
  ];

  const extractAt = (t: number): number[] => {
    const r1 = logRet[t];
    const r5 = closes[t] / closes[t - 5] - 1;
    const r21 = closes[t] / closes[t - 21] - 1;
    const sma10 = mean(closes.slice(t - 9, t + 1));
    const sma21 = mean(closes.slice(t - 20, t + 1));
    const sma63 = mean(closes.slice(t - 62, t + 1));
    const vol10 = stdDev(logRet.slice(t - 9, t + 1)) * Math.sqrt(252);
    const vol21 = stdDev(logRet.slice(t - 20, t + 1)) * Math.sqrt(252);
    const volRatio = vol21 > 1e-6 ? vol10 / vol21 : 1;
    const rsi = computeRsi(closes, t, 14);
    const vSlice = volumes.slice(t - 20, t + 1);
    const vStd = stdDev(vSlice);
    const volZ = vStd > 1e-6 ? (volumes[t] - mean(vSlice)) / vStd : 0;

    return [
      r1,
      r5,
      r21,
      closes[t] / sma10 - 1,
      closes[t] / sma21 - 1,
      closes[t] / sma63 - 1,
      vol10,
      vol21,
      volRatio,
      (rsi - 50) / 50,
      Math.max(-3, Math.min(3, volZ)),
    ].map((v) => {
      if (!Number.isFinite(v)) {
        missingHandled++;
        return 0;
      }
      return v;
    });
  };

  const X: number[][] = [];
  const y: number[] = [];
  const dates: string[] = [];

  for (let t = lookback; t < n - horizonDays; t++) {
    const feats = extractAt(t);
    const fwdSimpleReturn = closes[t + horizonDays] / closes[t] - 1;
    const fwdLogSlice = logRet.slice(t + 1, t + 1 + horizonDays);
    const fwdVol = stdDev(fwdLogSlice) * Math.sqrt(252);

    let target = fwdSimpleReturn;
    if (task === 'volatility_forecast') {
      target = fwdVol;
    } else if (task === 'direction_classification') {
      target = fwdSimpleReturn > 0 ? 1 : 0;
    } else if (task === 'risk_regime_classification') {
      const trailingVol = feats[7];
      target = fwdVol > trailingVol * 1.12 || fwdSimpleReturn < -0.025 ? 1 : 0;
    }

    if (Number.isFinite(target)) {
      X.push(feats);
      y.push(target);
      dates.push(bars[t].date);
    } else {
      missingHandled++;
    }
  }

  const latestFeatures = extractAt(n - 1);
  return { featureNames, X, y, dates, missingHandled, latestFeatures };
}

interface Scaler {
  means: number[];
  stds: number[];
}

function fitScaler(X: number[][]): Scaler {
  const d = X[0]?.length ?? 0;
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);
  for (let j = 0; j < d; j++) {
    const col = X.map((r) => r[j]);
    means[j] = mean(col);
    const s = stdDev(col);
    stds[j] = s > 1e-8 ? s : 1;
  }
  return { means, stds };
}

function applyScaler(X: number[][], scaler: Scaler): number[][] {
  return X.map((row) => row.map((v, j) => (v - scaler.means[j]) / scaler.stds[j]));
}

// ---------- Model Implementations ----------

interface FittedModel {
  predict: (X: number[][]) => number[];
  linearWeights?: number[];
}

function fitRidge(X: number[][], y: number[], alpha: number): FittedModel {
  const n = X.length;
  const d = X[0].length;
  // Augment with bias column 1 (unpenalized)
  const XtX: number[][] = Array.from({ length: d + 1 }, () => new Array<number>(d + 1).fill(0));
  const Xty = new Array<number>(d + 1).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [...X[i], 1];
    for (let j = 0; j <= d; j++) {
      Xty[j] += row[j] * y[i];
      for (let k = j; k <= d; k++) {
        XtX[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j <= d; j++) {
    for (let k = 0; k < j; k++) XtX[j][k] = XtX[k][j];
    if (j < d) XtX[j][j] += alpha;
  }

  const beta = solveLinearSystem(XtX, Xty, 1e-8);
  const w = beta.slice(0, d);
  const b = beta[d];
  return {
    linearWeights: w,
    predict: (Xin) => Xin.map((row) => row.reduce((acc, v, j) => acc + v * w[j], b)),
  };
}

function fitLasso(X: number[][], y: number[], lambda: number): FittedModel {
  const n = X.length;
  const d = X[0].length;
  const w = new Array<number>(d).fill(0);
  let b = mean(y);
  const colSq = Array.from({ length: d }, (_, j) => X.reduce((a, r) => a + r[j] * r[j], 0));

  for (let iter = 0; iter < 60; iter++) {
    // Update intercept
    let resMean = 0;
    for (let i = 0; i < n; i++) {
      let pred = 0;
      for (let j = 0; j < d; j++) pred += X[i][j] * w[j];
      resMean += y[i] - pred;
    }
    b = resMean / n;

    // Coordinate descent
    for (let j = 0; j < d; j++) {
      let rho = 0;
      for (let i = 0; i < n; i++) {
        let predWithoutJ = b;
        for (let k = 0; k < d; k++) {
          if (k !== j) predWithoutJ += X[i][k] * w[k];
        }
        rho += X[i][j] * (y[i] - predWithoutJ);
      }
      const thresh = lambda * n * 0.05;
      const denom = Math.max(1e-8, colSq[j]);
      if (rho < -thresh) w[j] = (rho + thresh) / denom;
      else if (rho > thresh) w[j] = (rho - thresh) / denom;
      else w[j] = 0;
    }
  }

  return {
    linearWeights: w,
    predict: (Xin) => Xin.map((row) => row.reduce((acc, v, j) => acc + v * w[j], b)),
  };
}

function fitLogistic(X: number[][], y: number[], l2: number): FittedModel {
  const n = X.length;
  const d = X[0].length;
  const w = new Array<number>(d).fill(0);
  let b = 0;
  const lr = 0.08;

  for (let epoch = 0; epoch < 140; epoch++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const z = X[i].reduce((acc, v, j) => acc + v * w[j], b);
      const p = 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      const err = p - y[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * X[i][j];
    }
    b -= (lr * gradB) / n;
    for (let j = 0; j < d; j++) {
      w[j] -= lr * (gradW[j] / n + (l2 * w[j]) / n);
    }
  }

  return {
    linearWeights: w,
    predict: (Xin) =>
      Xin.map((row) => {
        const z = row.reduce((acc, v, j) => acc + v * w[j], b);
        return 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));
      }),
  };
}

interface TreeNode {
  leafValue?: number;
  featureIdx?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

function buildCartTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  featureSubset?: number[]
): TreeNode {
  const vals = indices.map((i) => y[i]);
  const nodeMean = mean(vals);
  if (depth >= maxDepth || indices.length <= minSamplesLeaf * 2) {
    return { leafValue: nodeMean };
  }

  const d = X[0].length;
  const candFeatures = featureSubset ?? Array.from({ length: d }, (_, j) => j);

  let bestGain = 1e-10;
  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLeft: number[] = [];
  let bestRight: number[] = [];

  const totalSum = vals.reduce((a, b) => a + b, 0);
  const baseScore = (totalSum * totalSum) / indices.length;

  for (const j of candFeatures) {
    // Evaluate 8 quantile-spaced candidate thresholds for speed & stability
    const colVals = indices.map((i) => X[i][j]).sort((a, b) => a - b);
    for (let q = 1; q <= 7; q++) {
      const thresh = colVals[Math.floor((colVals.length * q) / 8)];
      const leftIdx: number[] = [];
      const rightIdx: number[] = [];
      let sumL = 0;
      let sumR = 0;
      for (const idx of indices) {
        if (X[idx][j] <= thresh) {
          leftIdx.push(idx);
          sumL += y[idx];
        } else {
          rightIdx.push(idx);
          sumR += y[idx];
        }
      }
      if (leftIdx.length < minSamplesLeaf || rightIdx.length < minSamplesLeaf) continue;
      const score = (sumL * sumL) / leftIdx.length + (sumR * sumR) / rightIdx.length;
      const gain = score - baseScore;
      if (gain > bestGain) {
        bestGain = gain;
        bestFeature = j;
        bestThreshold = thresh;
        bestLeft = leftIdx;
        bestRight = rightIdx;
      }
    }
  }

  if (bestFeature === -1) {
    return { leafValue: nodeMean };
  }

  return {
    featureIdx: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(X, y, bestLeft, depth + 1, maxDepth, minSamplesLeaf, featureSubset),
    right: buildCartTree(X, y, bestRight, depth + 1, maxDepth, minSamplesLeaf, featureSubset),
  };
}

function predictTree(node: TreeNode, row: number[]): number {
  if (node.leafValue !== undefined || node.featureIdx === undefined || node.threshold === undefined) {
    return node.leafValue ?? 0;
  }
  if (row[node.featureIdx] <= node.threshold) return predictTree(node.left!, row);
  return predictTree(node.right!, row);
}

function fitDecisionTree(X: number[][], y: number[], maxDepth: number): FittedModel {
  const indices = X.map((_, i) => i);
  const root = buildCartTree(X, y, indices, 0, maxDepth, 6);
  return {
    predict: (Xin) => Xin.map((row) => predictTree(root, row)),
  };
}

function fitRandomForest(
  X: number[][],
  y: number[],
  nEstimators: number,
  maxDepth: number,
  seed = 101
): FittedModel {
  const rng = createRng(seed);
  const n = X.length;
  const d = X[0].length;
  const mtry = Math.max(2, Math.round(Math.sqrt(d)));
  const trees: TreeNode[] = [];

  for (let t = 0; t < nEstimators; t++) {
    const bootIdx = Array.from({ length: n }, () => Math.floor(rng() * n));
    const allFeats = Array.from({ length: d }, (_, j) => j);
    // Fisher-Yates partial shuffle
    for (let j = allFeats.length - 1; j > 0; j--) {
      const k = Math.floor(rng() * (j + 1));
      const tmp = allFeats[j];
      allFeats[j] = allFeats[k];
      allFeats[k] = tmp;
    }
    const subset = allFeats.slice(0, mtry);
    trees.push(buildCartTree(X, y, bootIdx, 0, maxDepth, 6, subset));
  }

  return {
    predict: (Xin) =>
      Xin.map((row) => {
        let s = 0;
        for (let t = 0; t < trees.length; t++) s += predictTree(trees[t], row);
        return s / trees.length;
      }),
  };
}

/**
 * XGBoost-style Regularized Gradient Boosted Decision Trees.
 * For classification, fits log-odds residuals (Newton-step logistic boosting);
 * for regression, fits squared-error negative gradients with L2 leaf shrinkage.
 */
function fitGradientBoosting(
  X: number[][],
  y: number[],
  nEstimators: number,
  maxDepth: number,
  lr: number,
  isClassification: boolean
): FittedModel {
  const n = X.length;
  const initPred = isClassification
    ? Math.log(Math.max(1e-4, mean(y)) / Math.max(1e-4, 1 - mean(y)))
    : mean(y);
  const fPred = new Array<number>(n).fill(initPred);
  const trees: TreeNode[] = [];
  const indices = X.map((_, i) => i);

  for (let m = 0; m < nEstimators; m++) {
    const residuals = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      if (isClassification) {
        const p = 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, fPred[i]))));
        residuals[i] = y[i] - p;
      } else {
        residuals[i] = y[i] - fPred[i];
      }
    }
    const tree = buildCartTree(X, residuals, indices, 0, Math.min(3, maxDepth), 8);
    trees.push(tree);
    for (let i = 0; i < n; i++) {
      fPred[i] += lr * predictTree(tree, X[i]);
    }
  }

  return {
    predict: (Xin) =>
      Xin.map((row) => {
        let score = initPred;
        for (let m = 0; m < trees.length; m++) {
          score += lr * predictTree(trees[m], row);
        }
        return isClassification ? 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, score)))) : score;
      }),
  };
}

function fitKnn(X: number[][], y: number[], k: number): FittedModel {
  const safeK = Math.max(1, Math.min(X.length, k));
  return {
    predict: (Xin) =>
      Xin.map((row) => {
        const dists = X.map((tr, i) => {
          let d2 = 0;
          for (let j = 0; j < row.length; j++) {
            const diff = row[j] - tr[j];
            d2 += diff * diff;
          }
          return { d: Math.sqrt(d2), y: y[i] };
        }).sort((a, b) => a.d - b.d);

        let wSum = 0;
        let valSum = 0;
        for (let i = 0; i < safeK; i++) {
          const w = 1 / (dists[i].d + 1e-4);
          wSum += w;
          valSum += w * dists[i].y;
        }
        return valSum / wSum;
      }),
  };
}

function fitMlp(
  X: number[][],
  y: number[],
  hiddenSize: number,
  epochs: number,
  isClassification: boolean,
  seed = 303
): FittedModel {
  const rng = createRng(seed);
  const n = X.length;
  const d = X[0].length;
  const h = Math.max(4, Math.min(24, hiddenSize));
  const scale1 = Math.sqrt(2 / d);
  const W1 = Array.from({ length: h }, () =>
    Array.from({ length: d }, () => (rng() * 2 - 1) * scale1)
  );
  const b1 = new Array<number>(h).fill(0);
  const W2 = Array.from({ length: h }, () => (rng() * 2 - 1) * 0.2);
  let b2 = isClassification ? 0 : mean(y);
  const lr = 0.02;

  for (let ep = 0; ep < epochs; ep++) {
    for (let i = 0; i < n; i++) {
      const row = X[i];
      const hAct = new Array<number>(h);
      for (let k = 0; k < h; k++) {
        let z = b1[k];
        for (let j = 0; j < d; j++) z += W1[k][j] * row[j];
        hAct[k] = z > 0 ? z : 0.05 * z; // LeakyReLU
      }
      let out = b2;
      for (let k = 0; k < h; k++) out += W2[k] * hAct[k];
      const pred = isClassification
        ? 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, out))))
        : out;
      const err = pred - y[i];

      // Backprop with mild L2 weight decay
      b2 -= lr * err;
      for (let k = 0; k < h; k++) {
        const dH = err * W2[k] * (hAct[k] > 0 ? 1 : 0.05);
        W2[k] -= lr * (err * hAct[k] + 0.002 * W2[k]);
        b1[k] -= lr * dH;
        for (let j = 0; j < d; j++) {
          W1[k][j] -= lr * (dH * row[j] + 0.002 * W1[k][j]);
        }
      }
    }
  }

  return {
    predict: (Xin) =>
      Xin.map((row) => {
        let out = b2;
        for (let k = 0; k < h; k++) {
          let z = b1[k];
          for (let j = 0; j < d; j++) z += W1[k][j] * row[j];
          const act = z > 0 ? z : 0.05 * z;
          out += W2[k] * act;
        }
        return isClassification
          ? 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, out))))
          : out;
      }),
  };
}

/**
 * LightGBM-style Histogram-Binned Boosted Trees with gradient-weighted subsampling (GOSS)
 * and L2-shrunk deeper leaves.
 */
function fitLightGbmStyle(
  X: number[][],
  y: number[],
  nEstimators: number,
  maxDepth: number,
  lr: number,
  isClassification: boolean
): FittedModel {
  const n = X.length;
  const d = X[0].length;
  // Quantize features into 16 quantile bins derived strictly from training distribution
  const binEdges: number[][] = Array.from({ length: d }, (_, j) => {
    const sorted = X.map((r) => r[j]).sort((a, b) => a - b);
    const edges: number[] = [];
    for (let b = 1; b < 16; b++) {
      edges.push(sorted[Math.min(n - 1, Math.floor((b / 16) * n))]);
    }
    return edges;
  });

  const quantize = (rows: number[][]) =>
    rows.map((r) =>
      r.map((val, j) => {
        let bin = 0;
        const edges = binEdges[j];
        while (bin < edges.length && val > edges[bin]) bin++;
        return bin;
      })
    );

  const Xq = quantize(X);
  const initPred = isClassification
    ? Math.log(Math.max(1e-4, mean(y)) / Math.max(1e-4, 1 - mean(y)))
    : mean(y);
  const fPred = new Array<number>(n).fill(initPred);
  const trees: TreeNode[] = [];
  const rng = createRng(707);

  for (let m = 0; m < nEstimators; m++) {
    const residuals = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      if (isClassification) {
        const p = 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, fPred[i]))));
        residuals[i] = y[i] - p;
      } else {
        residuals[i] = y[i] - fPred[i];
      }
    }
    // GOSS-style selection: keep top 40% largest-gradient rows + 30% random small-gradient rows
    const ranked = residuals
      .map((r, i) => ({ i, absR: Math.abs(r) }))
      .sort((a, b) => b.absR - a.absR);
    const topCount = Math.max(12, Math.floor(n * 0.4));
    const idxSet = ranked.slice(0, topCount).map((x) => x.i);
    for (let k = topCount; k < ranked.length; k++) {
      if (rng() < 0.35) idxSet.push(ranked[k].i);
    }
    const tree = buildCartTree(Xq, residuals, idxSet, 0, Math.min(4, maxDepth + 1), 10);
    trees.push(tree);
    const shrink = lr * 0.85;
    for (let i = 0; i < n; i++) {
      fPred[i] += shrink * predictTree(tree, Xq[i]);
    }
  }

  return {
    predict: (Xin) => {
      const XinQ = quantize(Xin);
      return XinQ.map((row) => {
        let score = initPred;
        const shrink = lr * 0.85;
        for (let m = 0; m < trees.length; m++) {
          score += shrink * predictTree(trees[m], row);
        }
        return isClassification ? 1 / (1 + Math.exp(-Math.max(-15, Math.min(15, score)))) : score;
      });
    },
  };
}

/**
 * Support Vector Machine (RBF Kernel SVR / SVC via Landmark Nystrom Basis + Regularized Epsilon/Logistic Optimization).
 */
function fitRbfSvm(
  X: number[][],
  y: number[],
  l2Lambda: number,
  isClassification: boolean
): FittedModel {
  const n = X.length;
  const d = X[0].length;
  const gamma = 1 / Math.max(1, d);
  // Deterministic evenly spaced support landmarks across chronological training set
  const mLandmarks = Math.min(42, Math.max(12, Math.floor(n * 0.25)));
  const landmarks: number[][] = [];
  for (let k = 0; k < mLandmarks; k++) {
    const idx = Math.min(n - 1, Math.floor((k / Math.max(1, mLandmarks - 1)) * (n - 1)));
    landmarks.push(X[idx]);
  }

  const rbfMap = (rows: number[][]): number[][] =>
    rows.map((r) =>
      landmarks.map((lm) => {
        let d2 = 0;
        for (let j = 0; j < d; j++) {
          const diff = r[j] - lm[j];
          d2 += diff * diff;
        }
        return Math.exp(-gamma * d2);
      })
    );

  const Phi = rbfMap(X);
  const reg = Math.max(0.5, l2Lambda * 0.4);

  if (isClassification) {
    const clf = fitLogistic(Phi, y, reg);
    return {
      predict: (Xin) => clf.predict(rbfMap(Xin)),
    };
  }

  // Epsilon-insensitive SVR via IRLS + Huber-epsilon coordinate refinement
  const base = fitRidge(Phi, y, reg);
  const w = (base.linearWeights ?? new Array<number>(mLandmarks).fill(0)).slice();
  let b = mean(y) - mean(base.predict(Phi)) + mean(base.predict(Phi));
  // Compute exact intercept from residuals
  const initPred = base.predict(Phi);
  b = mean(y.map((yi, i) => yi - initPred[i]));
  const eps = Math.max(1e-4, 0.1 * stdDev(y));
  const lr = 0.04;

  for (let epoch = 0; epoch < 30; epoch++) {
    let gb = 0;
    const gw = new Array<number>(mLandmarks).fill(0);
    for (let i = 0; i < n; i++) {
      let pred = b;
      for (let k = 0; k < mLandmarks; k++) pred += w[k] * Phi[i][k];
      const err = pred - y[i];
      if (Math.abs(err) > eps) {
        const g = Math.sign(err);
        gb += g;
        for (let k = 0; k < mLandmarks; k++) gw[k] += g * Phi[i][k];
      }
    }
    b -= (lr * gb) / n;
    for (let k = 0; k < mLandmarks; k++) {
      w[k] -= lr * (gw[k] / n + (reg / n) * w[k]);
    }
  }

  return {
    predict: (Xin) =>
      rbfMap(Xin).map((row) => row.reduce((acc, v, k) => acc + v * w[k], b)),
  };
}

/**
 * Computes exact 3D PCA projection using Jacobi Eigenvalue Decomposition on the standardized training covariance matrix.
 */
function computePca3D(
  XTrain: number[][],
  XTest: number[][],
  yTest: number[],
  predTest: number[],
  datesTest: string[],
  featureNames: string[]
): PcaProjectionResult {
  const nTr = Math.max(1, XTrain.length);
  const d = featureNames.length;
  // Build d x d covariance matrix of standardized training features
  const C: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  for (let i = 0; i < XTrain.length; i++) {
    const row = XTrain[i];
    for (let j = 0; j < d; j++) {
      for (let k = j; k < d; k++) {
        C[j][k] += row[j] * row[k];
      }
    }
  }
  for (let j = 0; j < d; j++) {
    for (let k = j; k < d; k++) {
      C[j][k] /= Math.max(1, nTr - 1);
      C[k][j] = C[j][k];
    }
  }

  // Jacobi symmetric eigen-decomposition
  const A = C.map((r) => r.slice());
  const V: number[][] = Array.from({ length: d }, (_, i) =>
    Array.from({ length: d }, (_, j) => (i === j ? 1 : 0))
  );

  for (let sweep = 0; sweep < 60; sweep++) {
    let maxVal = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < d; i++) {
      for (let j = i + 1; j < d; j++) {
        if (Math.abs(A[i][j]) > maxVal) {
          maxVal = Math.abs(A[i][j]);
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-10) break;

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t =
      tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < d; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const eigenPairs = Array.from({ length: d }, (_, idx) => ({
    val: Math.max(0, A[idx][idx]),
    vec: V.map((row) => row[idx]),
  })).sort((a, b) => b.val - a.val);

  const totalVar = Math.max(
    1e-9,
    eigenPairs.reduce((acc, e) => acc + e.val, 0)
  );
  const top3 = eigenPairs.slice(0, 3);
  const ratios: [number, number, number] = [
    (top3[0]?.val ?? 0) / totalVar,
    (top3[1]?.val ?? 0) / totalVar,
    (top3[2]?.val ?? 0) / totalVar,
  ];
  const cumulativeExplainedPct = (ratios[0] + ratios[1] + ratios[2]) * 100;

  const pcLoadings = top3.map((pc, idx) => {
    let bestJ = 0;
    let bestAbs = -1;
    pc.vec.forEach((v, j) => {
      if (Math.abs(v) > bestAbs) {
        bestAbs = Math.abs(v);
        bestJ = j;
      }
    });
    return {
      pc: `PC${idx + 1}`,
      topFeature: featureNames[bestJ] ?? 'Feature',
      loading: pc.vec[bestJ] ?? 0,
    };
  });

  const projectVec = (row: number[], pcVec: number[]) =>
    row.reduce((acc, v, j) => acc + v * (pcVec[j] ?? 0), 0);

  const points: PcaPoint3D[] = XTest.map((row, idx) => ({
    pc1: projectVec(row, top3[0]?.vec ?? []),
    pc2: projectVec(row, top3[1]?.vec ?? []),
    pc3: projectVec(row, top3[2]?.vec ?? []),
    actual: yTest[idx] ?? 0,
    predicted: predTest[idx] ?? 0,
    date: datesTest[idx] ?? '',
  }));

  return {
    points,
    explainedVarianceRatios: ratios,
    cumulativeExplainedPct,
    pcLoadings,
  };
}

// ---------- Evaluation & Explainability ----------

function computeRegressionMetrics(actual: number[], pred: number[]) {
  const n = actual.length;
  let absErr = 0;
  let sqErr = 0;
  const yMean = mean(actual);
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const e = actual[i] - pred[i];
    absErr += Math.abs(e);
    sqErr += e * e;
    const d = actual[i] - yMean;
    ssTot += d * d;
  }
  const mae = absErr / n;
  const mse = sqErr / n;
  const rmse = Math.sqrt(mse);
  const r2 = ssTot > 1e-12 ? 1 - sqErr / ssTot : 0;
  return { mae, mse, rmse, r2 };
}

function computeClassificationMetrics(actual: number[], probPred: number[]) {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (let i = 0; i < actual.length; i++) {
    const pClass = probPred[i] >= 0.5 ? 1 : 0;
    if (actual[i] === 1 && pClass === 1) tp++;
    else if (actual[i] === 0 && pClass === 1) fp++;
    else if (actual[i] === 0 && pClass === 0) tn++;
    else fn++;
  }
  const accuracy = (tp + tn) / Math.max(1, actual.length);
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  // ROC Curve & AUC
  const pairs = probPred.map((p, i) => ({ p, y: actual[i] })).sort((a, b) => b.p - a.p);
  const posCount = actual.filter((v) => v === 1).length;
  const negCount = actual.length - posCount;
  const rocCurve: { fpr: number; tpr: number }[] = [{ fpr: 0, tpr: 0 }];
  let curTp = 0;
  let curFp = 0;
  for (const item of pairs) {
    if (item.y === 1) curTp++;
    else curFp++;
    rocCurve.push({
      fpr: negCount > 0 ? curFp / negCount : 0,
      tpr: posCount > 0 ? curTp / posCount : 0,
    });
  }
  let rocAuc = 0;
  for (let i = 1; i < rocCurve.length; i++) {
    rocAuc +=
      (rocCurve[i].fpr - rocCurve[i - 1].fpr) *
      0.5 *
      (rocCurve[i].tpr + rocCurve[i - 1].tpr);
  }
  // Subsample ROC curve to <= 35 points for clean plotting
  const step = Math.max(1, Math.floor(rocCurve.length / 32));
  const sampledRoc = rocCurve.filter((_, idx) => idx % step === 0 || idx === rocCurve.length - 1);

  return {
    accuracy,
    precision,
    recall,
    f1,
    rocAuc,
    confusionMatrix: [
      [tn, fp],
      [fn, tp],
    ] as [[number, number], [number, number]],
    rocCurve: sampledRoc,
  };
}

function computePermutationImportance(
  model: FittedModel,
  XTestScaled: number[][],
  yTest: number[],
  featureNames: string[],
  isClassification: boolean
): { feature: string; importance: number }[] {
  const basePred = model.predict(XTestScaled);
  const baseScore = isClassification
    ? computeClassificationMetrics(yTest, basePred).rocAuc
    : -computeRegressionMetrics(yTest, basePred).rmse;

  const rng = createRng(555);
  const importances = featureNames.map((feature, j) => {
    const XPerm = XTestScaled.map((r) => r.slice());
    // Shuffle column j
    for (let i = XPerm.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      const tmp = XPerm[i][j];
      XPerm[i][j] = XPerm[k][j];
      XPerm[k][j] = tmp;
    }
    const permPred = model.predict(XPerm);
    const permScore = isClassification
      ? computeClassificationMetrics(yTest, permPred).rocAuc
      : -computeRegressionMetrics(yTest, permPred).rmse;
    return { feature, importance: Math.max(0, baseScore - permScore) };
  });

  const total = importances.reduce((a, b) => a + b.importance, 0);
  return importances
    .map((x) => ({
      feature: x.feature,
      importance: total > 1e-10 ? x.importance / total : 1 / featureNames.length,
    }))
    .sort((a, b) => b.importance - a.importance);
}

/**
 * Local SHAP-style occlusion / linear attribution for the latest observation.
 */
function computeLocalAttributions(
  model: FittedModel,
  latestScaled: number[],
  rawLatest: number[],
  featureNames: string[]
): { feature: string; value: number; contribution: number }[] {
  const fullPred = model.predict([latestScaled])[0];
  return featureNames
    .map((feature, j) => {
      const masked = latestScaled.slice();
      masked[j] = 0; // set to training mean
      const withoutJ = model.predict([masked])[0];
      return {
        feature,
        value: rawLatest[j],
        contribution: fullPred - withoutJ,
      };
    })
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

export function runMlLaboratory(
  dataset: MarketDataset,
  config: MlConfig,
  selectedSymbols?: string[]
): MlRunResult {
  const targetSecurity =
    dataset.securities.find((s) => s.symbol === config.targetSymbol) ?? dataset.securities[0];
  const isClassification =
    config.task === 'direction_classification' || config.task === 'risk_regime_classification';

  const tab = buildTimeSeriesFeatures(targetSecurity, config.task, config.forecastHorizonDays);
  const total = tab.X.length;
  const splitIdx = Math.max(30, Math.min(total - 20, Math.floor(total * config.trainRatio)));

  const XTrainRaw = tab.X.slice(0, splitIdx);
  const yTrain = tab.y.slice(0, splitIdx);
  const XTestRaw = tab.X.slice(splitIdx);
  const yTest = tab.y.slice(splitIdx);
  const datesTest = tab.dates.slice(splitIdx);

  // Strict training-only standardization
  const scaler = fitScaler(XTrainRaw);
  const XTrain = applyScaler(XTrainRaw, scaler);
  const XTest = applyScaler(XTestRaw, scaler);
  const latestScaled = applyScaler([tab.latestFeatures], scaler)[0];

  type CandidateSpec = {
    id: string;
    name: string;
    family: string;
    isBaseline: boolean;
    fit: (Xtr: number[][], ytr: number[]) => FittedModel;
  };

  const candidates: CandidateSpec[] = isClassification
    ? [
        {
          id: 'baseline_majority',
          name: 'Historical Base-Rate Baseline',
          family: 'Baseline',
          isBaseline: true,
          fit: (_X, y) => {
            const p = mean(y);
            return { predict: (Xin) => Xin.map(() => p) };
          },
        },
        {
          id: 'logistic_l2',
          name: 'L2 Regularized Logistic Regression',
          family: 'Linear Classification',
          isBaseline: false,
          fit: (X, y) => fitLogistic(X, y, config.l2Lambda),
        },
        {
          id: 'decision_tree',
          name: 'CART Decision Tree',
          family: 'Tree-Based',
          isBaseline: false,
          fit: (X, y) => fitDecisionTree(X, y, config.maxDepth),
        },
        {
          id: 'random_forest',
          name: 'Random Forest Classifier',
          family: 'Bagged Ensemble',
          isBaseline: false,
          fit: (X, y) => fitRandomForest(X, y, config.nEstimators, config.maxDepth, 101),
        },
        {
          id: 'xgboost_style',
          name: 'XGBoost-Style Gradient Boosted Trees',
          family: 'Boosted Trees',
          isBaseline: false,
          fit: (X, y) =>
            fitGradientBoosting(X, y, config.nEstimators, config.maxDepth, config.learningRate, true),
        },
        {
          id: 'lightgbm_style',
          name: 'LightGBM-Style Histogram Boosted Trees',
          family: 'Histogram Boosting',
          isBaseline: false,
          fit: (X, y) =>
            fitLightGbmStyle(X, y, config.nEstimators, config.maxDepth, config.learningRate, true),
        },
        {
          id: 'svc_rbf',
          name: 'Support Vector Classifier (RBF Kernel)',
          family: 'Kernel SVM',
          isBaseline: false,
          fit: (X, y) => fitRbfSvm(X, y, config.l2Lambda, true),
        },
        {
          id: 'knn',
          name: `K-Nearest Neighbors (K=${config.knnNeighbors})`,
          family: 'Instance-Based',
          isBaseline: false,
          fit: (X, y) => fitKnn(X, y, config.knnNeighbors),
        },
        {
          id: 'mlp_nn',
          name: '2-Layer Neural Network (MLP)',
          family: 'Neural Network',
          isBaseline: false,
          fit: (X, y) => fitMlp(X, y, config.mlpHiddenSize, config.mlpEpochs, true, 303),
        },
      ]
    : [
        {
          id: 'baseline_mean',
          name: 'Historical Mean Baseline',
          family: 'Baseline',
          isBaseline: true,
          fit: (_X, y) => {
            const m = mean(y);
            return { predict: (Xin) => Xin.map(() => m) };
          },
        },
        {
          id: 'linear_ols',
          name: 'Ordinary Least Squares (Linear)',
          family: 'Linear Model',
          isBaseline: false,
          fit: (X, y) => fitRidge(X, y, 1e-4),
        },
        {
          id: 'ridge',
          name: `Ridge Regression (L2=${config.l2Lambda})`,
          family: 'Regularized Linear',
          isBaseline: false,
          fit: (X, y) => fitRidge(X, y, config.l2Lambda),
        },
        {
          id: 'lasso',
          name: `Lasso Regression (L1=${config.l1Lambda})`,
          family: 'Sparse Linear',
          isBaseline: false,
          fit: (X, y) => fitLasso(X, y, config.l1Lambda),
        },
        {
          id: 'svr_rbf',
          name: 'Support Vector Regression (RBF Kernel)',
          family: 'Kernel SVR',
          isBaseline: false,
          fit: (X, y) => fitRbfSvm(X, y, config.l2Lambda, false),
        },
        {
          id: 'decision_tree',
          name: 'CART Decision Tree',
          family: 'Tree-Based',
          isBaseline: false,
          fit: (X, y) => fitDecisionTree(X, y, config.maxDepth),
        },
        {
          id: 'random_forest',
          name: 'Random Forest Regressor',
          family: 'Bagged Ensemble',
          isBaseline: false,
          fit: (X, y) => fitRandomForest(X, y, config.nEstimators, config.maxDepth, 101),
        },
        {
          id: 'xgboost_style',
          name: 'XGBoost-Style Gradient Boosted Trees',
          family: 'Boosted Trees',
          isBaseline: false,
          fit: (X, y) =>
            fitGradientBoosting(X, y, config.nEstimators, config.maxDepth, config.learningRate, false),
        },
        {
          id: 'lightgbm_style',
          name: 'LightGBM-Style Histogram Boosted Trees',
          family: 'Histogram Boosting',
          isBaseline: false,
          fit: (X, y) =>
            fitLightGbmStyle(X, y, config.nEstimators, config.maxDepth, config.learningRate, false),
        },
        {
          id: 'knn',
          name: `K-Nearest Neighbors (K=${config.knnNeighbors})`,
          family: 'Instance-Based',
          isBaseline: false,
          fit: (X, y) => fitKnn(X, y, config.knnNeighbors),
        },
        {
          id: 'mlp_nn',
          name: '2-Layer Neural Network (MLP)',
          family: 'Neural Network',
          isBaseline: false,
          fit: (X, y) => fitMlp(X, y, config.mlpHiddenSize, config.mlpEpochs, false, 303),
        },
      ];

  const models: MlModelMetrics[] = candidates.map((spec) => {
    const t0 = performance.now();
    const fitted = spec.fit(XTrain, yTrain);
    const trainPred = fitted.predict(XTrain);
    const testPred = fitted.predict(XTest);
    const nextForecastValue = fitted.predict([latestScaled])[0];

    // Expanding-window walk-forward CV across training span
    const folds = Math.max(2, Math.min(5, config.walkForwardFolds));
    const wfScores: number[] = [];
    for (let f = 1; f <= folds; f++) {
      const wfEnd = Math.floor((splitIdx * (f + 1)) / (folds + 1));
      const wfNext = Math.min(splitIdx, Math.floor((splitIdx * (f + 2)) / (folds + 1)));
      if (wfEnd < 20 || wfNext - wfEnd < 5) continue;
      const scWf = fitScaler(tab.X.slice(0, wfEnd));
      const XwfTr = applyScaler(tab.X.slice(0, wfEnd), scWf);
      const ywfTr = tab.y.slice(0, wfEnd);
      const XwfVal = applyScaler(tab.X.slice(wfEnd, wfNext), scWf);
      const ywfVal = tab.y.slice(wfEnd, wfNext);
      const wfModel = spec.fit(XwfTr, ywfTr);
      const wfPred = wfModel.predict(XwfVal);
      if (isClassification) {
        wfScores.push(computeClassificationMetrics(ywfVal, wfPred).rocAuc);
      } else {
        wfScores.push(computeRegressionMetrics(ywfVal, wfPred).r2);
      }
    }

    const wfMean = wfScores.length > 0 ? mean(wfScores) : 0;
    const wfStd = wfScores.length > 1 ? stdDev(wfScores) : 0;

    const featureImportances = computePermutationImportance(
      fitted,
      XTest,
      yTest,
      tab.featureNames,
      isClassification
    );
    const latestSampleContributions = computeLocalAttributions(
      fitted,
      latestScaled,
      tab.latestFeatures,
      tab.featureNames
    );
    const trainTimeMs = Number((performance.now() - t0).toFixed(1));

    if (isClassification) {
      const inCls = computeClassificationMetrics(yTrain, trainPred);
      const outCls = computeClassificationMetrics(yTest, testPred);
      return {
        modelId: spec.id,
        modelName: spec.name,
        family: spec.family,
        isBaseline: spec.isBaseline,
        accuracy: outCls.accuracy,
        precision: outCls.precision,
        recall: outCls.recall,
        f1: outCls.f1,
        rocAuc: outCls.rocAuc,
        confusionMatrix: outCls.confusionMatrix,
        rocCurve: outCls.rocCurve,
        walkForwardMeanScore: wfMean,
        walkForwardStdScore: wfStd,
        overfittingGap: inCls.rocAuc - outCls.rocAuc,
        datesTest,
        actualTest: yTest,
        predictedTest: testPred,
        residualsTest: yTest.map((a, i) => a - testPred[i]),
        featureImportances,
        latestSampleContributions,
        nextForecastValue,
        trainTimeMs,
      };
    }

    const inReg = computeRegressionMetrics(yTrain, trainPred);
    const outReg = computeRegressionMetrics(yTest, testPred);
    return {
      modelId: spec.id,
      modelName: spec.name,
      family: spec.family,
      isBaseline: spec.isBaseline,
      mae: outReg.mae,
      mse: outReg.mse,
      rmse: outReg.rmse,
      r2Oos: outReg.r2,
      r2InSample: inReg.r2,
      walkForwardMeanScore: wfMean,
      walkForwardStdScore: wfStd,
      overfittingGap: inReg.r2 - outReg.r2,
      datesTest,
      actualTest: yTest,
      predictedTest: testPred,
      residualsTest: yTest.map((a, i) => a - testPred[i]),
      featureImportances,
      latestSampleContributions,
      nextForecastValue,
      trainTimeMs,
    };
  });

  // Select best model strictly by out-of-sample performance
  const sortedModels = models.slice().sort((a, b) => {
    if (isClassification) {
      return (b.rocAuc ?? 0) - (a.rocAuc ?? 0);
    }
    return (a.rmse ?? 1e9) - (b.rmse ?? 1e9);
  });

  const bestModel = sortedModels[0];
  const baseline = models.find((m) => m.isBaseline)!;
  const beatsBaseline = isClassification
    ? (bestModel.rocAuc ?? 0) > (baseline.rocAuc ?? 0.5) + 0.005
    : (bestModel.rmse ?? 1e9) < (baseline.rmse ?? 1e9) - 1e-6;

  const limitationsNote = !beatsBaseline
    ? `Out-of-sample check: None of the non-trivial ML models meaningfully beat the simple ${baseline.modelName} on unseen test observations. This reflects the low signal-to-noise ratio in short-horizon financial returns; shrinkage toward historical/CAPM equilibrium priors is recommended.`
    : bestModel.overfittingGap > 0.2
    ? `Overfitting alert: ${bestModel.modelName} achieved strong out-of-sample ranking, but exhibits an in-sample vs out-of-sample gap of ${bestModel.overfittingGap.toFixed(3)}. Regularization or simpler linear models (Ridge/Lasso) should be monitored closely.`
    : `Validated out-of-sample edge: ${bestModel.modelName} outperformed the ${baseline.modelName} on chronological holdout data with modest generalization gap (${bestModel.overfittingGap.toFixed(3)}).`;

  // Generate asset-level return & volatility forecasts for the active universe (Ridge + Gradient Boosting OOS selection)
  const universeSymbols = selectedSymbols ?? dataset.securities.map((s) => s.symbol);
  const allAssetExpectedReturnForecasts: Record<
    string,
    { forecastAnnualReturn: number; modelName: string; oosScore: number }
  > = {};
  const allAssetVolatilityForecasts: Record<
    string,
    { forecastAnnualVol: number; modelName: string; oosScore: number }
  > = {};

  for (const sym of universeSymbols) {
    const sec = dataset.securities.find((s) => s.symbol === sym);
    if (!sec) continue;

    // Return forecast (21-day horizon annualized)
    const rTab = buildTimeSeriesFeatures(sec, 'return_regression', 21);
    const sp = Math.max(30, Math.floor(rTab.X.length * 0.75));
    const scR = fitScaler(rTab.X.slice(0, sp));
    const XtrR = applyScaler(rTab.X.slice(0, sp), scR);
    const ytrR = rTab.y.slice(0, sp);
    const XteR = applyScaler(rTab.X.slice(sp), scR);
    const yteR = rTab.y.slice(sp);
    const latR = applyScaler([rTab.latestFeatures], scR);

    const ridgeM = fitRidge(XtrR, ytrR, config.l2Lambda);
    const gbM = fitGradientBoosting(XtrR, ytrR, 12, 2, 0.08, false);
    const baseM = { predict: (Xin: number[][]) => Xin.map(() => mean(ytrR)) };

    const candidatesR = [
      { name: 'Ridge (L2)', m: ridgeM },
      { name: 'Gradient Boosting', m: gbM },
      { name: 'Historical Mean', m: baseM },
    ].map((c) => ({
      ...c,
      metrics: computeRegressionMetrics(yteR, c.m.predict(XteR)),
    }));
    candidatesR.sort((a, b) => a.metrics.rmse - b.metrics.rmse);
    const winR = candidatesR[0];
    const raw21d = winR.m.predict(latR)[0];
    const annReturn = Math.max(-0.35, Math.min(0.65, raw21d * (252 / 21)));

    allAssetExpectedReturnForecasts[sym] = {
      forecastAnnualReturn: annReturn,
      modelName: winR.name,
      oosScore: winR.metrics.r2,
    };

    // Volatility forecast (10-day horizon)
    const vTab = buildTimeSeriesFeatures(sec, 'volatility_forecast', 10);
    const spV = Math.max(30, Math.floor(vTab.X.length * 0.75));
    const scV = fitScaler(vTab.X.slice(0, spV));
    const XtrV = applyScaler(vTab.X.slice(0, spV), scV);
    const ytrV = vTab.y.slice(0, spV);
    const XteV = applyScaler(vTab.X.slice(spV), scV);
    const yteV = vTab.y.slice(spV);
    const latV = applyScaler([vTab.latestFeatures], scV);

    const ridgeV = fitRidge(XtrV, ytrV, config.l2Lambda);
    const rfV = fitRandomForest(XtrV, ytrV, 12, 3, 202);
    const candidatesV = [
      { name: 'Ridge Vol', m: ridgeV },
      { name: 'Random Forest Vol', m: rfV },
    ].map((c) => ({
      ...c,
      metrics: computeRegressionMetrics(yteV, c.m.predict(XteV)),
    }));
    candidatesV.sort((a, b) => a.metrics.rmse - b.metrics.rmse);
    const winV = candidatesV[0];
    allAssetVolatilityForecasts[sym] = {
      forecastAnnualVol: Math.max(0.05, Math.min(0.95, winV.m.predict(latV)[0])),
      modelName: winV.name,
      oosScore: winV.metrics.r2,
    };
  }

  // Chronological hyperparameter validation sweep inside training set
  const tuneSplit = Math.max(24, Math.floor(XTrain.length * 0.72));
  const XTuneTr = XTrain.slice(0, tuneSplit);
  const yTuneTr = yTrain.slice(0, tuneSplit);
  const XTuneVal = XTrain.slice(tuneSplit);
  const yTuneVal = yTrain.slice(tuneSplit);
  let recommendedL2 = config.l2Lambda;
  let bestValScore = -1e9;
  for (const candL2 of [1, 5, 15, 35]) {
    const m = isClassification ? fitLogistic(XTuneTr, yTuneTr, candL2) : fitRidge(XTuneTr, yTuneTr, candL2);
    const p = m.predict(XTuneVal);
    const score = isClassification
      ? computeClassificationMetrics(yTuneVal, p).rocAuc
      : -computeRegressionMetrics(yTuneVal, p).rmse;
    if (score > bestValScore) {
      bestValScore = score;
      recommendedL2 = candL2;
    }
  }
  let recommendedDepth = config.maxDepth;
  let bestDepthScore = -1e9;
  for (const candDepth of [2, 3, 4]) {
    const m = fitRandomForest(XTuneTr, yTuneTr, Math.min(12, config.nEstimators), candDepth, 101);
    const p = m.predict(XTuneVal);
    const score = isClassification
      ? computeClassificationMetrics(yTuneVal, p).rocAuc
      : -computeRegressionMetrics(yTuneVal, p).rmse;
    if (score > bestDepthScore) {
      bestDepthScore = score;
      recommendedDepth = candDepth;
    }
  }

  const pcaProjection = computePca3D(
    XTrain,
    XTest,
    yTest,
    bestModel.predictedTest,
    datesTest,
    tab.featureNames
  );

  return {
    config,
    featureNames: tab.featureNames,
    totalSamples: total,
    trainSamples: splitIdx,
    testSamples: total - splitIdx,
    missingValuesHandled: tab.missingHandled,
    models: sortedModels,
    bestModelId: bestModel.modelId,
    beatsBaseline,
    limitationsNote,
    tuningSummary: {
      recommendedL2,
      recommendedDepth,
      validationMethod: `Chronological Holdout Validation inside Training Window (${tuneSplit}/${XTrain.length - tuneSplit} split)`,
    },
    pcaProjection,
    allAssetExpectedReturnForecasts,
    allAssetVolatilityForecasts,
  };
}
