import type {
  IntegratedDecisionResult,
  MarketDataset,
  MlConfig,
  OptimizationConfig,
  StochasticConfig,
} from '../types/quant.ts';
import { runMlLaboratory } from './mlEngine.ts';
import { runOptimizationEngine } from './optimizationEngine.ts';
import {
  analyzePortfolio,
  computeCovarianceAndCorrelation,
  computeVarBreakdown,
} from './portfolioEngine.ts';
import { runStochasticSimulation } from './stochasticEngine.ts';

export interface IntegratedPipelineOptions {
  dataset: MarketDataset;
  selectedSymbols: string[];
  optimizationConfig: OptimizationConfig;
  mlConfig: MlConfig;
  stochasticHorizonYears: number;
  stochasticNumPaths: number;
  stochasticSeed: number;
  mlBlendWeight: number; // tau in [0, 1]: 0 = pure historical/CAPM, 1 = pure ML view
}

export function runIntegratedDecisionPipeline(
  options: IntegratedPipelineOptions
): IntegratedDecisionResult {
  const {
    dataset,
    selectedSymbols,
    optimizationConfig,
    mlConfig,
    stochasticHorizonYears,
    stochasticNumPaths,
    stochasticSeed,
    mlBlendWeight,
  } = options;

  const securities = dataset.securities.filter((s) => selectedSymbols.includes(s.symbol));
  if (securities.length < 2) {
    throw new Error('Integrated Decision Engine requires at least 2 active securities.');
  }
  const symbols = securities.map((s) => s.symbol);

  // STEP 1 & 2: Historical Estimation + Out-of-Sample ML Forecasts
  const { meanVector: historicalExpectedReturns, covMatrix } = computeCovarianceAndCorrelation(
    securities.map((s) => s.simpleReturns),
    dataset.tradingDaysPerYear
  );

  const mlRun = runMlLaboratory(
    dataset,
    { ...mlConfig, targetSymbol: symbols[0], task: 'return_regression' },
    symbols
  );

  const mlBestModelsByAsset: Record<
    string,
    { modelName: string; oosR2: number; forecastReturn: number }
  > = {};
  const mlExpectedReturns = symbols.map((sym, idx) => {
    const fc = mlRun.allAssetExpectedReturnForecasts[sym];
    const val = fc ? fc.forecastAnnualReturn : historicalExpectedReturns[idx];
    mlBestModelsByAsset[sym] = {
      modelName: fc ? fc.modelName : 'Historical Mean',
      oosR2: fc ? fc.oosScore : 0,
      forecastReturn: val,
    };
    return val;
  });

  // Shrinkage blend (Black-Litterman spirit): E[R] = (1 - tau) * Hist + tau * ML_Forecast
  const tau = Math.min(1, Math.max(0, mlBlendWeight));
  const blendedExpectedReturns = historicalExpectedReturns.map(
    (hRet, i) => (1 - tau) * hRet + tau * mlExpectedReturns[i]
  );

  // STEP 3 & 4: Optimization Theory under blended return views and sample covariance
  const optimization = runOptimizationEngine(
    dataset,
    symbols,
    blendedExpectedReturns,
    covMatrix,
    optimizationConfig
  );

  // STEP 5: Portfolio Theory metrics evaluated at optimal weights
  const portfolio = analyzePortfolio({
    dataset,
    selectedSymbols: symbols,
    weights: optimization.weights,
    riskFreeRate: optimizationConfig.riskFreeRate,
    riskAversion: optimizationConfig.riskAversion,
    overrideExpectedReturns: blendedExpectedReturns,
  });

  // STEP 6: Risk Evaluation (VaR & Expected Shortfall at 95% and 99%)
  const var95 = computeVarBreakdown(
    portfolio,
    optimizationConfig.capital,
    0.95,
    1,
    dataset.tradingDaysPerYear
  );
  const var99 = computeVarBreakdown(
    portfolio,
    optimizationConfig.capital,
    0.99,
    1,
    dataset.tradingDaysPerYear
  );

  // STEP 7: Stochastic Calculus Forward Simulation of the Optimal Portfolio Capital
  const stochConfig: StochasticConfig = {
    model: 'gbm',
    s0: optimizationConfig.capital,
    mu: portfolio.expectedReturn,
    sigma: portfolio.volatility,
    horizonYears: stochasticHorizonYears,
    stepsPerYear: 252,
    numPaths: stochasticNumPaths,
    seed: stochasticSeed,
    kappa: 2.2,
    theta: portfolio.variance,
    xi: 0.3,
    rho: -0.45,
    strike: optimizationConfig.capital * 1.1,
    riskFreeRate: optimizationConfig.riskFreeRate,
  };
  const stochastic = runStochasticSimulation(stochConfig);

  // Strategy Comparison: Optimal vs Equal Weight (1/N) vs GMVP vs Tangency
  const buildBenchStrategy = (name: string, w: number[]) => {
    const p = analyzePortfolio({
      dataset,
      selectedSymbols: symbols,
      weights: w,
      riskFreeRate: optimizationConfig.riskFreeRate,
      riskAversion: optimizationConfig.riskAversion,
      overrideExpectedReturns: blendedExpectedReturns,
    });
    const v95 = computeVarBreakdown(p, optimizationConfig.capital, 0.95, 1, dataset.tradingDaysPerYear);
    return {
      name,
      expectedReturn: p.expectedReturn,
      volatility: p.volatility,
      sharpeRatio: p.sharpeRatio,
      var95Amount: v95.historicalVarAmount,
      maxDrawdown: p.maxDrawdown,
      weights: w,
    };
  };

  const eqWeights = new Array<number>(symbols.length).fill(1 / symbols.length);
  const strategyComparison = [
    {
      name: `QUANTIX Optimal (${optimizationConfig.objective.replace(/_/g, ' ')})`,
      expectedReturn: portfolio.expectedReturn,
      volatility: portfolio.volatility,
      sharpeRatio: portfolio.sharpeRatio,
      var95Amount: var95.historicalVarAmount,
      maxDrawdown: portfolio.maxDrawdown,
      weights: optimization.weights,
    },
    buildBenchStrategy('Equal Weight (1/N)', eqWeights),
    buildBenchStrategy('Global Min Variance (GMVP)', portfolio.gmvp.weights),
    buildBenchStrategy('Max Sharpe Tangency', portfolio.tangency.weights),
  ];

  const topAllocText = symbols
    .map((s, i) => ({ s, w: optimization.weights[i] }))
    .sort((a, b) => b.w - a.w)
    .slice(0, 3)
    .map((x) => `${x.s} at ${(x.w * 100).toFixed(1)}%`)
    .join(', ');

  const narrativeJustification = [
    `Machine Learning View Integration: Out-of-sample validated models (blended at τ = ${(tau * 100).toFixed(0)}%) adjusted expected annual returns across ${symbols.length} PSX securities while preserving empirical cross-asset covariance structure.`,
    `Optimization & Diversification: Under ${optimizationConfig.objective.replace(/_/g, ' ')} subject to [${(optimizationConfig.minWeight * 100).toFixed(0)}%, ${(optimizationConfig.maxWeight * 100).toFixed(0)}%] bounds, the solver concentrated capital in ${topAllocText}, achieving a Diversification Ratio of ${portfolio.diversificationRatio.toFixed(2)} and Sharpe Ratio of ${portfolio.sharpeRatio.toFixed(3)}.`,
    `Stochastic Forward Horizon (${stochasticHorizonYears}Y): Geometric Brownian Motion Monte Carlo (${stochasticNumPaths} paths, seed ${stochasticSeed}) projects median terminal wealth of ${dataset.currency} ${stochastic.summaryStats.medianTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })} with ${(stochastic.summaryStats.probProfit * 100).toFixed(1)}% probability of exceeding initial capital.`,
    `Tail Risk Bound: Daily 95% Historical VaR stands at ${(var95.historicalVarPct * 100).toFixed(2)}% (${dataset.currency} ${var95.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}), with Expected Shortfall (CVaR) of ${(var95.historicalCvarPct * 100).toFixed(2)}%.`,
  ];

  const modelConfidenceAndLimitations = [
    `Data Provenance: ${dataset.sourceLabel}. Historical variance-covariance estimates assume stationarity over the estimation window.`,
    `ML Predictability Caveat: Financial return predictability is inherently noisy; out-of-sample R² near zero indicates weak linear/nonlinear predictability, justifying the τ = ${(tau * 100).toFixed(0)}% shrinkage blend toward equilibrium returns.`,
    `Parametric & GBM Assumptions: Standard GBM assumes constant drift, constant volatility, and log-normal terminal returns without jumps; extreme PSX macro/liquidity shocks can produce fatter tails than Gaussian parametric VaR implies.`,
    `Academic Decision Support Notice: Outputs represent mathematical optimization under stated assumptions, not guaranteed investment advice.`,
  ];

  return {
    timestamp: new Date().toISOString(),
    datasetName: dataset.name,
    sourceLabel: dataset.sourceLabel,
    selectedSymbols: symbols,
    mlBlendWeight: tau,
    blendedExpectedReturns,
    historicalExpectedReturns,
    mlExpectedReturns,
    mlBestModelsByAsset,
    portfolio,
    optimization,
    stochastic,
    var95,
    var99,
    strategyComparison,
    narrativeJustification,
    modelConfidenceAndLimitations,
  };
}
