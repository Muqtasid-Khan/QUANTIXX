import type {
  ConvergencePoint,
  KktDiagnostics,
  MarketDataset,
  OptimizationConfig,
  OptimizationResult,
  SensitivityPoint,
} from '../types/quant.ts';
import { dot, matVec, norm2, quadForm } from './mathUtils.ts';

/**
 * Exact Euclidean projection onto the box-constrained simplex:
 *   min 0.5 ||w - v||^2   s.t.   sum(w_i) = 1,  lower_i <= w_i <= upper_i
 * Solved via exact KKT bisection on the Lagrange multiplier lambda.
 */
export function projectBoxSimplex(
  v: number[],
  lower: number | number[],
  upper: number | number[]
): number[] {
  const n = v.length;
  const lo = Array.isArray(lower) ? lower : new Array<number>(n).fill(lower);
  const hi = Array.isArray(upper) ? upper : new Array<number>(n).fill(upper);

  // Ensure feasibility of box sum
  const sumLo = lo.reduce((a, b) => a + b, 0);
  const sumHi = hi.reduce((a, b) => a + b, 0);
  if (sumLo > 1 + 1e-9) {
    return new Array<number>(n).fill(1 / n);
  }
  if (sumHi < 1 - 1e-9) {
    return new Array<number>(n).fill(1 / n);
  }

  let lowLam = Math.min(...v.map((vi, i) => vi - hi[i])) - 10;
  let highLam = Math.max(...v.map((vi, i) => vi - lo[i])) + 10;

  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lowLam + highLam);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += Math.min(hi[i], Math.max(lo[i], v[i] - mid));
    }
    if (sum > 1) {
      lowLam = mid;
    } else {
      highLam = mid;
    }
    if (Math.abs(sum - 1) < 1e-11) break;
  }

  const lam = 0.5 * (lowLam + highLam);
  const w = v.map((vi, i) => Math.min(hi[i], Math.max(lo[i], vi - lam)));
  // Exact normalization cleanup
  const diff = 1 - w.reduce((a, b) => a + b, 0);
  if (Math.abs(diff) > 1e-12) {
    const adjustable = w
      .map((wi, i) => ({ i, room: diff > 0 ? hi[i] - wi : wi - lo[i] }))
      .filter((x) => x.room > 1e-9);
    const totalRoom = adjustable.reduce((a, b) => a + b.room, 0);
    if (totalRoom > 1e-9) {
      for (const item of adjustable) {
        w[item.i] += diff * (item.room / totalRoom);
      }
    }
  }
  return w;
}

/**
 * Projection for Long-Short portfolios with sum(w) = 1, box bounds, and gross leverage sum(|w|) <= L.
 */
function projectLongShort(
  v: number[],
  lower: number,
  upper: number,
  grossLeverageLimit: number
): number[] {
  // First project onto sum(w)=1 with box [lower, upper]
  let w = projectBoxSimplex(v, lower, upper);
  const gross = w.reduce((acc, wi) => acc + Math.abs(wi), 0);
  if (gross > grossLeverageLimit && gross > 1e-9) {
    // Shrink deviations around equal weight 1/n until gross leverage <= limit
    const eq = 1 / w.length;
    let loAlpha = 0;
    let hiAlpha = 1;
    for (let it = 0; it < 40; it++) {
      const alpha = 0.5 * (loAlpha + hiAlpha);
      const cand = w.map((wi) => eq + alpha * (wi - eq));
      const g = cand.reduce((acc, c) => acc + Math.abs(c), 0);
      if (g <= grossLeverageLimit) loAlpha = alpha;
      else hiAlpha = alpha;
    }
    w = w.map((wi) => eq + loAlpha * (wi - eq));
  }
  return w;
}

/**
 * Solves Quadratic Program: min 0.5 w^T Sigma w  s.t. sum(w)=1, l <= w <= u, and optional w^T mu >= targetReturn.
 */
export function solveMeanVarianceForTarget(
  mu: number[],
  Sigma: number[][],
  targetReturn: number | null,
  minW: number,
  maxW: number,
  allowShort: boolean,
  grossLeverageLimit = 1.6
): { weights: number[]; iterations: number; history: ConvergencePoint[] } {
  const n = mu.length;
  let w = new Array<number>(n).fill(1 / n);
  const history: ConvergencePoint[] = [];

  // Check if targetReturn is achievable inside bounds
  const maxFeasibleReturn = (() => {
    const sorted = mu.map((m, i) => ({ m, i })).sort((a, b) => b.m - a.m);
    const tmp = new Array<number>(n).fill(minW);
    let rem = 1 - n * minW;
    for (const item of sorted) {
      const add = Math.min(maxW - minW, Math.max(0, rem));
      tmp[item.i] += add;
      rem -= add;
    }
    return dot(tmp, mu);
  })();

  const effectiveTarget =
    targetReturn !== null ? Math.min(targetReturn, maxFeasibleReturn - 1e-6) : null;

  let rho = 25; // Augmented Lagrangian penalty for target return
  let nuTarget = 0; // Dual multiplier for targetReturn
  const maxIter = 240;

  for (let iter = 1; iter <= maxIter; iter++) {
    const Sw = matVec(Sigma, w);
    const currentRet = dot(w, mu);
    const deficit = effectiveTarget !== null ? Math.max(0, effectiveTarget - currentRet) : 0;

    // Gradient of L(w) = 0.5 w^T Sigma w + 0.5*rho*max(0, target - w^T mu)^2 + nu*(target - w^T mu)
    const grad = Sw.map((g, i) => {
      let val = g;
      if (effectiveTarget !== null && (deficit > 0 || nuTarget > 0)) {
        val -= (nuTarget + rho * deficit) * mu[i];
      }
      return val;
    });

    // Adaptive step size via Lipschitz bound of Hessian
    const diagMax = Math.max(...Sigma.map((r, i) => r[i]), 1e-4);
    const muNorm2 = dot(mu, mu);
    const lip = diagMax * 2 + (effectiveTarget !== null ? rho * muNorm2 : 0) + 1;
    const step = 0.85 / lip;

    const candidate = w.map((wi, i) => wi - step * grad[i]);
    const wNext = allowShort
      ? projectLongShort(candidate, minW, maxW, grossLeverageLimit)
      : projectBoxSimplex(candidate, minW, maxW);

    const diffNorm = norm2(wNext.map((v, i) => v - w[i]));
    w = wNext;

    if (effectiveTarget !== null && iter % 20 === 0) {
      const retAfter = dot(w, mu);
      const viol = Math.max(0, effectiveTarget - retAfter);
      nuTarget = Math.max(0, nuTarget + rho * viol * 0.5);
      if (viol > 1e-4) rho = Math.min(1200, rho * 1.4);
    }

    if (iter === 1 || iter % 10 === 0 || diffNorm < 1e-8) {
      history.push({
        iteration: iter,
        objective: 0.5 * quadForm(w, Sigma),
        gradNorm: norm2(grad),
        feasibilityError: Math.max(Math.abs(w.reduce((a, b) => a + b, 0) - 1), deficit),
      });
    }

    if (diffNorm < 1e-8 && deficit < 1e-5) {
      return { weights: w, iterations: iter, history };
    }
  }

  return { weights: w, iterations: maxIter, history };
}

/**
 * Full Optimization Theory Engine solving LP, QP, NLP (Max Sharpe), Utility, and Multi-Objective formulations
 * with sector caps, transaction costs, KKT verification, convergence curve, and sensitivity sweep.
 */
export function runOptimizationEngine(
  dataset: MarketDataset,
  selectedSymbols: string[],
  meanVector: number[],
  covMatrix: number[][],
  config: OptimizationConfig
): OptimizationResult {
  const securities = dataset.securities.filter((s) => selectedSymbols.includes(s.symbol));
  const n = securities.length;
  if (n < 2) throw new Error('Optimization requires at least 2 selected securities.');

  const symbols = securities.map((s) => s.symbol);
  const sectors = securities.map((s) => s.sector);
  const equalWeights = new Array<number>(n).fill(1 / n);
  const w0 =
    config.initialWeights && config.initialWeights.length === n
      ? config.initialWeights
      : equalWeights;

  const minW = config.allowShortSelling ? Math.min(config.minWeight, -0.35) : Math.max(0, config.minWeight);
  const maxW = Math.min(1, Math.max(minW + 0.05, config.maxWeight));
  const tcPenalty = config.transactionCostBps / 10000;

  const projectWeights = (v: number[]): number[] => {
    let proj = config.allowShortSelling
      ? projectLongShort(v, minW, maxW, config.grossLeverageLimit)
      : projectBoxSimplex(v, minW, maxW);

    // Enforce sector cap softly via iterative scaling if requested (< 1)
    if (config.sectorCap < 0.999 && !config.allowShortSelling) {
      const uniqueSectors = Array.from(new Set(sectors));
      if (uniqueSectors.length * config.sectorCap >= 1 - 1e-6) {
        for (let pass = 0; pass < 8; pass++) {
          let adjusted = false;
          for (const sec of uniqueSectors) {
            const idxs = sectors
              .map((s, idx) => (s === sec ? idx : -1))
              .filter((idx) => idx >= 0);
            const secSum = idxs.reduce((a, idx) => a + proj[idx], 0);
            if (secSum > config.sectorCap + 1e-6) {
              const scale = config.sectorCap / secSum;
              for (const idx of idxs) proj[idx] *= scale;
              adjusted = true;
            }
          }
          if (!adjusted) break;
          proj = projectBoxSimplex(proj, minW, maxW);
        }
      }
    }
    return proj;
  };

  let w = equalWeights.slice();
  const convergenceHistory: ConvergencePoint[] = [];
  let nuTarget = 0;
  let rhoPenalty = 40;
  const maxIter = 300;
  let finalGrad: number[] = new Array<number>(n).fill(0);
  let lastIter = 0;

  const evalObjectiveAndGrad = (
    curW: number[]
  ): { obj: number; grad: number[]; constraintViol: number } => {
    const ret = dot(curW, meanVector);
    const Sw = matVec(covMatrix, curW);
    const varP = Math.max(1e-12, dot(curW, Sw));
    const volP = Math.sqrt(varP);

    // Smooth Huberized transaction cost sum |w_i - w0_i|
    const eps = 1e-4;
    let tcCost = 0;
    const tcGrad = curW.map((wi, i) => {
      const d = wi - w0[i];
      const root = Math.sqrt(d * d + eps * eps);
      tcCost += tcPenalty * (root - eps);
      return tcPenalty * (d / root);
    });

    // Volatility cap penalty if maxAcceptableVolatility < 1
    const maxVar = config.maxAcceptableVolatility ** 2;
    const varViol = Math.max(0, varP - maxVar);

    let obj = 0;
    const grad = new Array<number>(n).fill(0);
    let constraintViol = varViol;

    if (config.objective === 'max_return_lp') {
      // Linear Program: min -mu^T w + tc + vol penalty
      obj = -ret + tcCost + 0.5 * rhoPenalty * varViol * varViol;
      for (let i = 0; i < n; i++) {
        grad[i] = -meanVector[i] + tcGrad[i] + (varViol > 0 ? rhoPenalty * varViol * 2 * Sw[i] : 0);
      }
    } else if (config.objective === 'min_variance') {
      obj = 0.5 * varP + tcCost;
      for (let i = 0; i < n; i++) grad[i] = Sw[i] + tcGrad[i];
    } else if (config.objective === 'target_return') {
      const retDeficit = Math.max(0, config.targetReturn - ret);
      constraintViol = Math.max(constraintViol, retDeficit);
      obj = 0.5 * varP + tcCost + nuTarget * retDeficit + 0.5 * rhoPenalty * retDeficit * retDeficit;
      for (let i = 0; i < n; i++) {
        grad[i] =
          Sw[i] +
          tcGrad[i] -
          (retDeficit > 0 || nuTarget > 0 ? (nuTarget + rhoPenalty * retDeficit) * meanVector[i] : 0);
      }
    } else if (config.objective === 'utility_max') {
      // min -(mu^T w - (A/2) w^T Sigma w) + tc
      const A = config.riskAversion;
      obj = -(ret - 0.5 * A * varP) + tcCost + 0.5 * rhoPenalty * varViol * varViol;
      for (let i = 0; i < n; i++) {
        grad[i] = -meanVector[i] + A * Sw[i] + tcGrad[i] + (varViol > 0 ? rhoPenalty * varViol * 2 * Sw[i] : 0);
      }
    } else if (config.objective === 'multi_objective') {
      // min alpha * (w^T Sigma w) - (1 - alpha) * (w^T mu)
      const alpha = config.multiObjectiveAlpha;
      obj = alpha * 0.5 * varP - (1 - alpha) * ret + tcCost + 0.5 * rhoPenalty * varViol * varViol;
      for (let i = 0; i < n; i++) {
        grad[i] =
          alpha * Sw[i] -
          (1 - alpha) * meanVector[i] +
          tcGrad[i] +
          (varViol > 0 ? rhoPenalty * varViol * 2 * Sw[i] : 0);
      }
    } else {
      // max_sharpe (Nonlinear fractional programming): min -Sharpe(w) + tc + volCap
      const excess = ret - config.riskFreeRate;
      const sharpe = excess / volP;
      obj = -sharpe + tcCost + 0.5 * rhoPenalty * varViol * varViol;
      for (let i = 0; i < n; i++) {
        const dSharpe = (meanVector[i] * volP - excess * (Sw[i] / volP)) / varP;
        grad[i] = -dSharpe + tcGrad[i] + (varViol > 0 ? rhoPenalty * varViol * 2 * Sw[i] : 0);
      }
    }

    return { obj, grad, constraintViol };
  };

  for (let iter = 1; iter <= maxIter; iter++) {
    lastIter = iter;
    const { obj, grad, constraintViol } = evalObjectiveAndGrad(w);
    finalGrad = grad;

    // Armijo backtracking line search with projected gradient step
    let alpha = 0.35;
    let accepted = false;
    let wNext = w;
    for (let ls = 0; ls < 18; ls++) {
      const cand = w.map((wi, i) => wi - alpha * grad[i]);
      const proj = projectWeights(cand);
      const { obj: nextObj } = evalObjectiveAndGrad(proj);
      const stepVec = proj.map((p, i) => p - w[i]);
      if (nextObj <= obj + 1e-4 * dot(grad, stepVec)) {
        wNext = proj;
        accepted = true;
        break;
      }
      alpha *= 0.5;
    }
    if (!accepted) {
      wNext = projectWeights(w.map((wi, i) => wi - 0.01 * grad[i]));
    }

    const delta = norm2(wNext.map((v, i) => v - w[i]));
    w = wNext;

    if (config.objective === 'target_return' && iter % 20 === 0) {
      const retDeficit = Math.max(0, config.targetReturn - dot(w, meanVector));
      nuTarget = Math.max(0, nuTarget + 0.5 * rhoPenalty * retDeficit);
      if (retDeficit > 1e-4) rhoPenalty = Math.min(1500, rhoPenalty * 1.45);
    }

    // Compute projected gradient norm for KKT stationarity monitoring
    const projGradStep = projectWeights(w.map((wi, i) => wi - 0.1 * grad[i])).map((p, i) => (p - w[i]) / 0.1);
    const kktStationarity = norm2(projGradStep);

    if (iter === 1 || iter % 8 === 0 || delta < 1e-7) {
      convergenceHistory.push({
        iteration: iter,
        objective: obj,
        gradNorm: kktStationarity,
        feasibilityError: Math.max(Math.abs(w.reduce((a, b) => a + b, 0) - 1), constraintViol),
      });
    }

    if (delta < 1e-7 && kktStationarity < 1e-4) break;
  }

  // KKT Multiplier & Residual Diagnostics
  // At optimum: grad f(w*) + lambda * 1 - nu_lower + nu_upper = 0
  const interiorIndices = w
    .map((wi, i) => ({ wi, i }))
    .filter((x) => x.wi > minW + 1e-4 && x.wi < maxW - 1e-4);
  const budgetLambda =
    interiorIndices.length > 0
      ? -interiorIndices.reduce((acc, x) => acc + finalGrad[x.i], 0) / interiorIndices.length
      : -finalGrad.reduce((a, b) => a + b, 0) / n;

  let compSlackness = 0;
  let dualValid = true;
  let stationaritySq = 0;
  for (let i = 0; i < n; i++) {
    const residual = finalGrad[i] + budgetLambda;
    if (w[i] <= minW + 1e-4) {
      // Lower bound active: multiplier nu_lower = residual >= 0
      if (residual < -1e-2) dualValid = false;
      compSlackness += Math.abs(residual * (w[i] - minW));
    } else if (w[i] >= maxW - 1e-4) {
      // Upper bound active: multiplier nu_upper = -residual >= 0
      if (-residual < -1e-2) dualValid = false;
      compSlackness += Math.abs(residual * (maxW - w[i]));
    } else {
      stationaritySq += residual * residual;
    }
  }

  const expectedReturn = dot(w, meanVector);
  const variance = quadForm(w, covMatrix);
  const volatility = Math.sqrt(variance);
  const sharpeRatio = volatility > 1e-10 ? (expectedReturn - config.riskFreeRate) / volatility : 0;
  const utility = expectedReturn - 0.5 * config.riskAversion * variance;
  const turnoverCost = w.reduce((acc, wi, i) => acc + Math.abs(wi - w0[i]) * tcPenalty, 0);

  const eqRet = dot(equalWeights, meanVector);
  const eqVol = Math.sqrt(quadForm(equalWeights, covMatrix));
  const eqSharpe = eqVol > 1e-10 ? (eqRet - config.riskFreeRate) / eqVol : 0;

  // Sensitivity Analysis: sweep risk aversion or risk-free rate (10 steps)
  const sensitivityCurve: SensitivityPoint[] = [];
  const sensitivityParamName =
    config.objective === 'utility_max'
      ? 'Risk Aversion (A)'
      : config.objective === 'multi_objective'
      ? 'Variance Weight (alpha)'
      : 'Risk-Free Rate (Rf)';

  for (let s = 0; s < 10; s++) {
    let paramVal = 0;
    let modW = w;
    if (config.objective === 'utility_max') {
      paramVal = 1 + s * 1.0;
      const sol = solveMeanVarianceForTarget(meanVector, covMatrix, null, minW, maxW, config.allowShortSelling);
      // Simple Newton/gradient adjust for utility A
      let tw = sol.weights.slice();
      for (let k = 0; k < 60; k++) {
        const Sw = matVec(covMatrix, tw);
        const g = Sw.map((v, i) => paramVal * v - meanVector[i]);
        tw = projectWeights(tw.map((wi, i) => wi - 0.1 * g[i]));
      }
      modW = tw;
    } else if (config.objective === 'multi_objective') {
      paramVal = 0.1 + s * 0.09;
      let tw = equalWeights.slice();
      for (let k = 0; k < 60; k++) {
        const Sw = matVec(covMatrix, tw);
        const g = Sw.map((v, i) => paramVal * v - (1 - paramVal) * meanVector[i]);
        tw = projectWeights(tw.map((wi, i) => wi - 0.15 * g[i]));
      }
      modW = tw;
    } else {
      paramVal = 0.06 + s * 0.015; // 6% to 19.5% Rf
      const sol = solveMeanVarianceForTarget(
        meanVector,
        covMatrix,
        config.objective === 'target_return' ? config.targetReturn : null,
        minW,
        maxW,
        config.allowShortSelling
      );
      modW = config.objective === 'max_sharpe'
        ? (() => {
            let tw = w.slice();
            for (let k = 0; k < 50; k++) {
              const r = dot(tw, meanVector);
              const Sw = matVec(covMatrix, tw);
              const vp = Math.max(1e-10, dot(tw, Sw));
              const sp = Math.sqrt(vp);
              const ex = r - paramVal;
              const g = Sw.map((sv, i) => -(meanVector[i] * sp - ex * (sv / sp)) / vp);
              tw = projectWeights(tw.map((wi, i) => wi - 0.1 * g[i]));
            }
            return tw;
          })()
        : sol.weights;
    }

    const sRet = dot(modW, meanVector);
    const sVol = Math.sqrt(quadForm(modW, covMatrix));
    const rfRef = sensitivityParamName === 'Risk-Free Rate (Rf)' ? paramVal : config.riskFreeRate;
    sensitivityCurve.push({
      paramValue: paramVal,
      expectedReturn: sRet,
      volatility: sVol,
      sharpeRatio: sVol > 1e-10 ? (sRet - rfRef) / sVol : 0,
      weights: modW,
    });
  }

  const formulaMap: Record<OptimizationConfig['objective'], string> = {
    max_sharpe: 'max_w  (w^T μ - Rf) / sqrt(w^T Σ w)   s.t.  1^T w = 1,  l <= w <= u',
    min_variance: 'min_w  (1/2) w^T Σ w   s.t.  1^T w = 1,  l <= w <= u',
    target_return: 'min_w  (1/2) w^T Σ w   s.t.  w^T μ >= R_target,  1^T w = 1,  l <= w <= u',
    max_return_lp: 'max_w  w^T μ   s.t.  1^T w = 1,  l <= w <= u,  sector_k <= C_k',
    utility_max: 'max_w  w^T μ - (A/2) w^T Σ w - tc*||w - w0||_1   s.t.  1^T w = 1',
    multi_objective: 'min_w  α (1/2 w^T Σ w) - (1 - α) w^T μ   s.t.  1^T w = 1,  l <= w <= u',
  };

  const topAlloc = symbols
    .map((sym, i) => ({ sym, weight: w[i] }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((x) => `${x.sym} (${(x.weight * 100).toFixed(1)}%)`)
    .join(', ');

  const kkt: KktDiagnostics = {
    stationarityResidual: Math.sqrt(stationaritySq),
    primalFeasibilityError: Math.abs(w.reduce((a, b) => a + b, 0) - 1),
    complementarySlackness: compSlackness,
    dualFeasibilityValid: dualValid,
    budgetMultiplierLambda: budgetLambda,
    targetReturnMultiplierMu: nuTarget,
    converged: lastIter < maxIter,
    iterations: lastIter,
    solverMethod:
      config.objective === 'max_return_lp'
        ? 'Projected Simplex Linear Program'
        : config.objective === 'max_sharpe'
        ? 'Armijo Projected Gradient Ascent (NLP)'
        : 'Augmented Lagrangian + Exact KKT Box-Simplex QP',
  };

  const sharpeGain = sharpeRatio - eqSharpe;
  const interpretation = `Solver (${kkt.solverMethod}) converged in ${kkt.iterations} iterations with primal feasibility error ${kkt.primalFeasibilityError.toExponential(2)} and KKT stationarity residual ${kkt.stationarityResidual.toExponential(2)}. Top allocations are ${topAlloc}, achieving expected return ${(expectedReturn * 100).toFixed(2)}% at ${(volatility * 100).toFixed(2)}% volatility (Sharpe ${sharpeRatio.toFixed(3)}, ${sharpeGain >= 0 ? '+' : ''}${sharpeGain.toFixed(3)} vs 1/N equal-weight).`;

  return {
    config,
    symbols,
    weights: w,
    equalWeights,
    expectedReturn,
    volatility,
    variance,
    sharpeRatio,
    utility,
    turnoverCost,
    equalWeightMetrics: {
      expectedReturn: eqRet,
      volatility: eqVol,
      sharpeRatio: eqSharpe,
    },
    kkt,
    convergenceHistory,
    sensitivityCurve,
    sensitivityParamName,
    formulaLatex: formulaMap[config.objective],
    interpretation,
  };
}
