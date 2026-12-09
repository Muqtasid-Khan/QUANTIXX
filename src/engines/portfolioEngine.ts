import type {
  CapmAssetStats,
  ConfidenceLevel,
  FrontierPoint,
  MarketDataset,
  PortfolioMetrics,
  VarBreakdown,
} from '../types/quant.ts';
import {
  choleskyDecomposition,
  createRng,
  dot,
  inverseNormalCdf,
  mean,
  normalPdf,
  quadForm,
  quantile,
  sampleNormal,
  solveLinearSystem,
  stdDev,
} from './mathUtils.ts';
import { projectBoxSimplex, solveMeanVarianceForTarget } from './optimizationEngine.ts';

export interface PortfolioComputeOptions {
  dataset: MarketDataset;
  selectedSymbols: string[];
  weights: number[];
  riskFreeRate: number;
  riskAversion: number;
  overrideExpectedReturns?: number[]; // e.g. ML-blended expected returns
  twoAssetPair?: [number, number];
}

export function computeCovarianceAndCorrelation(
  returnSeriesList: number[][],
  tradingDaysPerYear = 252
): { meanVector: number[]; covMatrix: number[][]; corrMatrix: number[][] } {
  const n = returnSeriesList.length;
  if (n < 2) {
    throw new Error('Covariance estimation requires at least two return series.');
  }
  if (!Number.isFinite(tradingDaysPerYear) || tradingDaysPerYear <= 0) {
    throw new Error('Trading days per year must be a positive finite number.');
  }
  const T = returnSeriesList[0]?.length ?? 0;
  if (T < 2) {
    throw new Error('Covariance estimation requires at least two observations per asset.');
  }
  for (let i = 0; i < n; i++) {
    if (returnSeriesList[i].length !== T) {
      throw new Error(
        'Selected assets have unequal return-series lengths. Align observations by trading date before portfolio analysis.'
      );
    }
    if (!returnSeriesList[i].every(Number.isFinite)) {
      throw new Error(`Return series ${i + 1} contains missing or non-finite values.`);
    }
  }
  const meansDaily = returnSeriesList.map((r) => mean(r));
  const meanVector = meansDaily.map((m) => m * tradingDaysPerYear);

  const covMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const corrMatrix: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  for (let i = 0; i < n; i++) {
    const ri = returnSeriesList[i].slice(-T);
    const mi = meansDaily[i];
    for (let j = i; j < n; j++) {
      const rj = returnSeriesList[j].slice(-T);
      const mj = meansDaily[j];
      let sum = 0;
      for (let t = 0; t < T; t++) {
        sum += (ri[t] - mi) * (rj[t] - mj);
      }
      const covAnn = (sum / Math.max(1, T - 1)) * tradingDaysPerYear;
      covMatrix[i][j] = covAnn;
      covMatrix[j][i] = covAnn;
    }
  }

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const denom = Math.sqrt(Math.max(1e-14, covMatrix[i][i] * covMatrix[j][j]));
      corrMatrix[i][j] = i === j ? 1 : Math.min(1, Math.max(-1, covMatrix[i][j] / denom));
    }
  }

  return { meanVector, covMatrix, corrMatrix };
}

export function analyzePortfolio(options: PortfolioComputeOptions): PortfolioMetrics {
  const {
    dataset,
    selectedSymbols,
    weights,
    riskFreeRate,
    riskAversion,
    overrideExpectedReturns,
    twoAssetPair = [0, 1],
  } = options;

  const securities = dataset.securities.filter((s) => selectedSymbols.includes(s.symbol));
  const n = securities.length;
  if (n < 2) {
    throw new Error('Portfolio engine requires at least 2 selected securities.');
  }

  const tradingDays = dataset.tradingDaysPerYear || 252;
  const returnsList = securities.map((s) => s.simpleReturns);
  const { meanVector: histMeanVector, covMatrix, corrMatrix } = computeCovarianceAndCorrelation(
    returnsList,
    tradingDays
  );

  const meanVector =
    overrideExpectedReturns && overrideExpectedReturns.length === n
      ? overrideExpectedReturns
      : histMeanVector;

  // Normalize weights safely if slight drift
  const sumW = weights.reduce((a, b) => a + b, 0);
  const w =
    weights.length === n && Math.abs(sumW) > 1e-8
      ? weights.map((v) => v / sumW)
      : new Array<number>(n).fill(1 / n);

  const expectedReturn = dot(w, meanVector);
  const varianceAnn = quadForm(w, covMatrix);
  const volatility = Math.sqrt(varianceAnn);
  const sharpeRatio = volatility > 1e-10 ? (expectedReturn - riskFreeRate) / volatility : 0;
  const utility = expectedReturn - 0.5 * riskAversion * varianceAnn;

  // Diversification ratio = (sum w_i sigma_i) / sigma_p
  const weightedVolSum = w.reduce(
    (acc, wi, i) => acc + Math.abs(wi) * Math.sqrt(Math.max(0, covMatrix[i][i])),
    0
  );
  const diversificationRatio = volatility > 1e-10 ? weightedVolSum / volatility : 1;

  // Portfolio daily returns, equity curve, rolling volatility, drawdown
  const T = Math.min(...returnsList.map((r) => r.length));
  const alignedDates = dataset.dates.slice(dataset.dates.length - T);
  const marketR = dataset.benchmark.simpleReturns.slice(-T);
  const marketMeanAnn = mean(marketR) * tradingDays;
  const marketVarAnn = stdDev(marketR) ** 2 * tradingDays;

  const portfolioDailyReturns: number[] = [];
  for (let t = 0; t < T; t++) {
    let rP = 0;
    for (let i = 0; i < n; i++) {
      const series = returnsList[i];
      rP += w[i] * series[series.length - T + t];
    }
    portfolioDailyReturns.push(rP);
  }

  // Downside deviation for Sortino
  const dailyRf = riskFreeRate / tradingDays;
  let downsideSqSum = 0;
  for (let t = 0; t < T; t++) {
    const diff = Math.min(0, portfolioDailyReturns[t] - dailyRf);
    downsideSqSum += diff * diff;
  }
  const downsideDevAnn = Math.sqrt((downsideSqSum / Math.max(1, T)) * tradingDays);
  const sortinoRatio =
    downsideDevAnn > 1e-10 ? (expectedReturn - riskFreeRate) / downsideDevAnn : 0;

  // Drawdown & equity curve
  let equity = 100;
  let peak = 100;
  let maxDrawdown = 0;
  const drawdownSeries: { date: string; drawdown: number; equity: number }[] = [];
  for (let t = 0; t < T; t++) {
    equity *= 1 + portfolioDailyReturns[t];
    if (equity > peak) peak = equity;
    const dd = (equity - peak) / peak; // negative or 0
    if (dd < maxDrawdown) maxDrawdown = dd;
    drawdownSeries.push({ date: alignedDates[t], drawdown: dd, equity });
  }
  const calmarRatio = Math.abs(maxDrawdown) > 1e-8 ? expectedReturn / Math.abs(maxDrawdown) : 0;

  // Rolling Volatility (21d and 63d)
  const rollingVol21: { date: string; vol: number }[] = [];
  const rollingVol63: { date: string; vol: number }[] = [];
  for (let t = 21; t <= T; t++) {
    const slice21 = portfolioDailyReturns.slice(t - 21, t);
    rollingVol21.push({ date: alignedDates[t - 1], vol: stdDev(slice21) * Math.sqrt(tradingDays) });
  }
  for (let t = 63; t <= T; t++) {
    const slice63 = portfolioDailyReturns.slice(t - 63, t);
    rollingVol63.push({ date: alignedDates[t - 1], vol: stdDev(slice63) * Math.sqrt(tradingDays) });
  }

  // CAPM Asset Statistics
  const assetStats: CapmAssetStats[] = securities.map((sec, i) => {
    const ri = sec.simpleReturns.slice(-T);
    const mi = mean(ri);
    const mm = mean(marketR);
    let covM = 0;
    for (let t = 0; t < T; t++) covM += (ri[t] - mi) * (marketR[t] - mm);
    const covAnn = (covM / Math.max(1, T - 1)) * tradingDays;
    const beta = marketVarAnn > 1e-12 ? covAnn / marketVarAnn : 1;
    const annualReturn = meanVector[i];
    const annualVolatility = Math.sqrt(Math.max(0, covMatrix[i][i]));
    const capmExpectedReturn = riskFreeRate + beta * (marketMeanAnn - riskFreeRate);
    const alpha = annualReturn - capmExpectedReturn;
    const sharpe = annualVolatility > 1e-10 ? (annualReturn - riskFreeRate) / annualVolatility : 0;
    const treynor = Math.abs(beta) > 1e-6 ? (annualReturn - riskFreeRate) / beta : 0;

    return {
      symbol: sec.symbol,
      name: sec.name,
      sector: sec.sector,
      annualReturn,
      annualVolatility,
      beta,
      capmExpectedReturn,
      alpha,
      sharpeRatio: sharpe,
      treynorRatio: treynor,
    };
  });

  const portfolioBeta = w.reduce((acc, wi, i) => acc + wi * assetStats[i].beta, 0);

  // Global Minimum Variance Portfolio (Long-only constrained via convex solver)
  const gmvpSolved = solveMeanVarianceForTarget(meanVector, covMatrix, null, 0, 1, false);
  const gmvp: FrontierPoint = {
    expectedReturn: dot(gmvpSolved.weights, meanVector),
    volatility: Math.sqrt(quadForm(gmvpSolved.weights, covMatrix)),
    sharpeRatio: 0,
    weights: gmvpSolved.weights,
  };
  gmvp.sharpeRatio =
    gmvp.volatility > 1e-10 ? (gmvp.expectedReturn - riskFreeRate) / gmvp.volatility : 0;

  // Efficient Frontier (32 points from GMVP return to max asset return)
  const maxRet = Math.max(...meanVector);
  const minRet = gmvp.expectedReturn;
  const efficientFrontier: FrontierPoint[] = [gmvp];
  const nFrontier = 30;
  for (let k = 1; k <= nFrontier; k++) {
    const targetR = minRet + ((maxRet - minRet) * k) / nFrontier;
    const sol = solveMeanVarianceForTarget(meanVector, covMatrix, targetR, 0, 1, false);
    const ret = dot(sol.weights, meanVector);
    const vol = Math.sqrt(quadForm(sol.weights, covMatrix));
    const sr = vol > 1e-10 ? (ret - riskFreeRate) / vol : 0;
    efficientFrontier.push({ expectedReturn: ret, volatility: vol, sharpeRatio: sr, weights: sol.weights });
  }

  // Tangency Portfolio (Max Sharpe along frontier / unconstrained analytical check)
  let tangency = efficientFrontier[0];
  for (const pt of efficientFrontier) {
    if (pt.sharpeRatio > tangency.sharpeRatio) tangency = pt;
  }
  // Refine tangency directly via excess-return QP: Sigma^-1 (mu - rf) when feasible long-only
  const excess = meanVector.map((m) => Math.max(0.0001, m - riskFreeRate));
  const rawTan = solveLinearSystem(covMatrix, excess, 1e-6);
  const rawSum = rawTan.reduce((a, b) => a + b, 0);
  if (rawSum > 0 && rawTan.every((v) => v >= -0.02)) {
    const tanProj = projectBoxSimplex(
      rawTan.map((v) => v / rawSum),
      0,
      1
    );
    const tRet = dot(tanProj, meanVector);
    const tVol = Math.sqrt(quadForm(tanProj, covMatrix));
    const tSr = tVol > 1e-10 ? (tRet - riskFreeRate) / tVol : 0;
    if (tSr > tangency.sharpeRatio) {
      tangency = { expectedReturn: tRet, volatility: tVol, sharpeRatio: tSr, weights: tanProj };
    }
  }

  // Two-asset analytical curve for selected pair
  const iA = Math.min(n - 1, Math.max(0, twoAssetPair[0]));
  const iB = Math.min(n - 1, Math.max(0, twoAssetPair[1] === iA ? (iA + 1) % n : twoAssetPair[1]));
  const twoAssetCurve: FrontierPoint[] = [];
  for (let step = 0; step <= 40; step++) {
    const wa = step / 40;
    const wb = 1 - wa;
    const pairW = new Array<number>(n).fill(0);
    pairW[iA] = wa;
    pairW[iB] = wb;
    const r = dot(pairW, meanVector);
    const v = Math.sqrt(quadForm(pairW, covMatrix));
    twoAssetCurve.push({
      expectedReturn: r,
      volatility: v,
      sharpeRatio: v > 1e-10 ? (r - riskFreeRate) / v : 0,
      weights: pairW,
    });
  }

  // Feasible Random Portfolio Cloud (Dirichlet-like random long-only portfolios for scatter context)
  const rng = createRng(98765);
  const feasibleCloud: { expectedReturn: number; volatility: number; sharpeRatio: number }[] = [];
  for (let p = 0; p < 220; p++) {
    const raw = Array.from({ length: n }, () => -Math.log(Math.max(1e-9, rng())));
    const s = raw.reduce((a, b) => a + b, 0);
    const rw = raw.map((v) => v / s);
    const r = dot(rw, meanVector);
    const v = Math.sqrt(quadForm(rw, covMatrix));
    feasibleCloud.push({
      expectedReturn: r,
      volatility: v,
      sharpeRatio: v > 1e-10 ? (r - riskFreeRate) / v : 0,
    });
  }

  return {
    symbols: securities.map((s) => s.symbol),
    weights: w,
    expectedReturn,
    variance: varianceAnn,
    volatility,
    sharpeRatio,
    sortinoRatio,
    calmarRatio,
    utility,
    diversificationRatio,
    portfolioBeta,
    maxDrawdown: Math.abs(maxDrawdown),
    meanVector,
    covMatrix,
    corrMatrix,
    assetStats,
    gmvp,
    tangency,
    efficientFrontier,
    twoAssetCurve,
    feasibleCloud,
    rollingVol21,
    rollingVol63,
    drawdownSeries,
    portfolioDailyReturns,
  };
}

/**
 * Computes Historical, Parametric (Gaussian), and Monte Carlo Value at Risk (VaR)
 * and Expected Shortfall (CVaR) at confidence levels 95%, 99%, 99.5%.
 */
export function computeVarBreakdown(
  portfolio: PortfolioMetrics,
  capital: number,
  confidence: ConfidenceLevel,
  horizonDays = 1,
  tradingDays = 252,
  mcSeed = 4242
): VarBreakdown {
  if (!Number.isFinite(capital) || capital < 0) {
    throw new Error('VaR capital must be a non-negative finite number.');
  }
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1) {
    throw new Error('VaR confidence must be strictly between 0 and 1.');
  }
  if (!Number.isInteger(horizonDays) || horizonDays < 1) {
    throw new Error('VaR horizon must be a positive whole number of trading days.');
  }
  if (!Number.isFinite(tradingDays) || tradingDays <= 0) {
    throw new Error('Trading days must be a positive finite number.');
  }

  const dailyReturns = portfolio.portfolioDailyReturns;
  if (dailyReturns.length < 2 || !dailyReturns.every(Number.isFinite)) {
    throw new Error('VaR requires at least two finite portfolio daily returns.');
  }
  const nAssets = portfolio.weights.length;
  if (
    nAssets < 1 ||
    portfolio.covMatrix.length !== nAssets ||
    portfolio.meanVector.length !== nAssets ||
    portfolio.covMatrix.some((row) => row.length !== nAssets)
  ) {
    throw new Error('VaR portfolio weights, mean vector, and covariance matrix dimensions do not match.');
  }
  if (
    !portfolio.weights.every(Number.isFinite) ||
    !portfolio.meanVector.every(Number.isFinite) ||
    !Number.isFinite(portfolio.expectedReturn) ||
    !Number.isFinite(portfolio.volatility)
  ) {
    throw new Error('VaR portfolio inputs must all be finite numbers.');
  }

  const horizonScale = Math.sqrt(horizonDays);

  // 1. Historical Simulation VaR & CVaR (losses expressed as positive percentages)
  const dailyLosses = dailyReturns.map((r) => -r).sort((a, b) => a - b); // ascending: tail is top (right)
  const histVar1d = Math.max(0, quantile(dailyLosses, confidence));
  const tailCutoffIdx = Math.floor(dailyLosses.length * confidence);
  const tailLosses = dailyLosses.slice(tailCutoffIdx);
  const histCvar1d = tailLosses.length > 0 ? Math.max(0, mean(tailLosses)) : histVar1d;

  const historicalVarPct = histVar1d * horizonScale;
  const historicalCvarPct = histCvar1d * horizonScale;

  // 2. Parametric Normal VaR & CVaR
  const dailyMean = portfolio.expectedReturn / tradingDays;
  const dailyVol = portfolio.volatility / Math.sqrt(tradingDays);
  const hMean = dailyMean * horizonDays;
  const hVol = dailyVol * horizonScale;
  const zAlpha = inverseNormalCdf(confidence);
  const parametricVarPct = Math.max(0, zAlpha * hVol - hMean);
  const parametricCvarPct = Math.max(
    0,
    (normalPdf(zAlpha) / (1 - confidence)) * hVol - hMean
  );

  // 3. Correlated Multivariate Normal Monte Carlo VaR & CVaR (5,000 draws)
  const rng = createRng(mcSeed);
  const n = portfolio.weights.length;
  const dailyCov = portfolio.covMatrix.map((row) => row.map((v) => v / tradingDays));
  const L = choleskyDecomposition(dailyCov);
  const dailyMuVec = portfolio.meanVector.map((m) => m / tradingDays);
  const nSims = 5000;
  const mcLosses: number[] = [];

  for (let s = 0; s < nSims; s++) {
    const z = Array.from({ length: n }, () => sampleNormal(rng));
    let portReturn = 0;
    for (let i = 0; i < n; i++) {
      let corrZ = 0;
      for (let j = 0; j <= i; j++) corrZ += L[i][j] * z[j];
      const assetR = dailyMuVec[i] * horizonDays + corrZ * horizonScale;
      portReturn += portfolio.weights[i] * assetR;
    }
    mcLosses.push(-portReturn);
  }
  mcLosses.sort((a, b) => a - b);
  const mcVarPct = Math.max(0, quantile(mcLosses, confidence));
  const mcTail = mcLosses.slice(Math.floor(nSims * confidence));
  const mcCvarPct = mcTail.length > 0 ? Math.max(0, mean(mcTail)) : mcVarPct;

  // Loss distribution histogram bins (for visualization)
  const scaledHistLosses = dailyLosses.map((l) => l * horizonScale);
  const minL = Math.min(...scaledHistLosses);
  const maxL = Math.max(...scaledHistLosses);
  const numBins = 28;
  const step = Math.max(1e-5, (maxL - minL) / numBins);
  const lossDistributionBins = Array.from({ length: numBins }, (_, b) => {
    const binStart = minL + b * step;
    const binEnd = binStart + step;
    const count = scaledHistLosses.filter((v) =>
      b === numBins - 1 ? v >= binStart && v <= binEnd : v >= binStart && v < binEnd
    ).length;
    return {
      binStart,
      binEnd,
      count,
      isTail: binStart >= historicalVarPct,
    };
  });

  return {
    confidence,
    horizonDays,
    historicalVarPct,
    historicalCvarPct,
    parametricVarPct,
    parametricCvarPct,
    monteCarloVarPct: mcVarPct,
    monteCarloCvarPct: mcCvarPct,
    historicalVarAmount: historicalVarPct * capital,
    historicalCvarAmount: historicalCvarPct * capital,
    parametricVarAmount: parametricVarPct * capital,
    monteCarloVarAmount: mcVarPct * capital,
    lossDistributionBins,
  };
}
