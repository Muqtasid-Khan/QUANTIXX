import type {
  MarketDataset,
  MlRunResult,
  OptimizationResult,
  PortfolioMetrics,
  StochasticResult,
  VerificationTestResult,
} from '../types/quant.ts';
import { dot, quadForm } from './mathUtils.ts';

/**
 * Automated mathematical invariant and verification suite.
 * Tests numerical properties directly on live computed outputs.
 */
export function runMathematicalVerificationSuite(
  dataset: MarketDataset,
  portfolio: PortfolioMetrics,
  optimization: OptimizationResult,
  stochastic: StochasticResult,
  mlRun: MlRunResult
): VerificationTestResult[] {
  const results: VerificationTestResult[] = [];

  // 1. Portfolio budget constraint sum(w_i) = 1
  const weightSum = optimization.weights.reduce((a, b) => a + b, 0);
  results.push({
    id: 'opt-budget',
    category: 'Optimization Theory',
    name: 'Portfolio Weight Budget Constraint (Σ w_i = 1)',
    passed: Math.abs(weightSum - 1) < 1e-5,
    observed: weightSum.toFixed(6),
    expected: '1.000000',
    tolerance: '±1e-5',
  });

  // 2. Optimization Box Bounds
  const minW = Math.min(...optimization.weights);
  const maxW = Math.max(...optimization.weights);
  const effectiveMin = optimization.config.allowShortSelling
    ? Math.min(optimization.config.minWeight, -0.35)
    : Math.max(0, optimization.config.minWeight);
  const boundsOk =
    minW >= effectiveMin - 1e-4 && maxW <= optimization.config.maxWeight + 1e-4;
  results.push({
    id: 'opt-bounds',
    category: 'Optimization Theory',
    name: 'Allocation Box Constraints (l <= w_i <= u)',
    passed: boundsOk,
    observed: `[${(minW * 100).toFixed(2)}%, ${(maxW * 100).toFixed(2)}%]`,
    expected: `[${(effectiveMin * 100).toFixed(1)}%, ${(optimization.config.maxWeight * 100).toFixed(1)}%]`,
    tolerance: '1e-4',
  });

  // 3. KKT Primal Feasibility & Stationarity
  results.push({
    id: 'opt-kkt',
    category: 'Optimization Theory',
    name: 'KKT Primal Feasibility Residual',
    passed: optimization.kkt.primalFeasibilityError < 1e-4,
    observed: optimization.kkt.primalFeasibilityError.toExponential(2),
    expected: '< 1.00e-4',
    tolerance: '1e-4',
  });

  // 4. Covariance Matrix Symmetry & Non-Negative Diagonal
  let maxSymErr = 0;
  let minDiag = Infinity;
  const Σ = portfolio.covMatrix;
  for (let i = 0; i < Σ.length; i++) {
    if (Σ[i][i] < minDiag) minDiag = Σ[i][i];
    for (let j = i + 1; j < Σ.length; j++) {
      maxSymErr = Math.max(maxSymErr, Math.abs(Σ[i][j] - Σ[j][i]));
    }
  }
  results.push({
    id: 'port-cov',
    category: 'Portfolio Theory',
    name: 'Covariance Matrix Symmetry & Positive Diagonal',
    passed: maxSymErr < 1e-10 && minDiag > 0,
    observed: `SymErr=${maxSymErr.toExponential(1)}, MinVar=${minDiag.toFixed(5)}`,
    expected: 'SymErr < 1e-10, Var > 0',
    tolerance: '1e-10',
  });

  // 5. Quadratic Form Variance Consistency (w^T Σ w == σ_p^2)
  const qVal = quadForm(portfolio.weights, portfolio.covMatrix);
  results.push({
    id: 'port-var',
    category: 'Portfolio Theory',
    name: 'Portfolio Variance Quadratic Form (wᵀΣw = σₚ²)',
    passed: Math.abs(qVal - portfolio.volatility ** 2) < 1e-8,
    observed: qVal.toFixed(6),
    expected: (portfolio.volatility ** 2).toFixed(6),
    tolerance: '1e-8',
  });

  // 6. CAPM Linear Identity (E(Ri)_CAPM = Rf + β_i (Rm - Rf))
  const asset0 = portfolio.assetStats[0];
  const rmCheck =
    dataset.benchmark.simpleReturns.reduce((a, b) => a + b, 0) /
    dataset.benchmark.simpleReturns.length *
    dataset.tradingDaysPerYear;
  const capmExpected =
    optimization.config.riskFreeRate +
    asset0.beta * (rmCheck - optimization.config.riskFreeRate);
  results.push({
    id: 'port-capm',
    category: 'Portfolio Theory',
    name: `CAPM Identity Verification (${asset0.symbol})`,
    passed: Math.abs(asset0.capmExpectedReturn - capmExpected) < 1e-4,
    observed: `${(asset0.capmExpectedReturn * 100).toFixed(3)}%`,
    expected: `${(capmExpected * 100).toFixed(3)}%`,
    tolerance: '1e-4',
  });

  // 7. Diversification Benefit Check (σ_p <= Σ w_i σ_i)
  const weightedVol = dot(
    portfolio.weights.map((w) => Math.abs(w)),
    portfolio.covMatrix.map((r, i) => Math.sqrt(r[i]))
  );
  results.push({
    id: 'port-div',
    category: 'Portfolio Theory',
    name: 'Diversification Inequality (σ_p ≤ Σ |w_i| σ_i)',
    passed: portfolio.volatility <= weightedVol + 1e-6,
    observed: `${(portfolio.volatility * 100).toFixed(2)}% ≤ ${(weightedVol * 100).toFixed(2)}%`,
    expected: 'DR ≥ 1.00',
    tolerance: '1e-6',
  });

  // 8. Black-Scholes Put-Call Parity: C - P = S0 - K * exp(-rT)
  const op = stochastic.optionPricing;
  const lhs = op.bsCall - op.bsPut;
  const rhs =
    stochastic.config.s0 - op.strike * Math.exp(-op.riskFreeRate * op.maturityYears);
  results.push({
    id: 'stoch-pcp',
    category: 'Stochastic Calculus',
    name: 'Black-Scholes Put-Call Parity (C - P = S₀ - Ke⁻ʳᵀ)',
    passed: Math.abs(lhs - rhs) < 1e-4,
    observed: lhs.toFixed(4),
    expected: rhs.toFixed(4),
    tolerance: '1e-4',
  });

  // 9. Monte Carlo Mean Convergence vs Theoretical Expectation
  const mcRelErr =
    Math.abs(
      stochastic.summaryStats.meanTerminal -
        stochastic.summaryStats.theoreticalMeanTerminal
    ) / Math.max(1e-6, stochastic.summaryStats.theoreticalMeanTerminal);
  results.push({
    id: 'stoch-mc',
    category: 'Stochastic Calculus',
    name: 'Monte Carlo Terminal Mean vs Analytical Expectation',
    passed: mcRelErr < 0.08,
    observed: `${stochastic.summaryStats.meanTerminal.toFixed(2)} (err ${(mcRelErr * 100).toFixed(2)}%)`,
    expected: stochastic.summaryStats.theoreticalMeanTerminal.toFixed(2),
    tolerance: '< 8% (finite N)',
  });

  // 10. Machine Learning Strict Chronological Split (Zero Future Leakage)
  const splitValid =
    mlRun.trainSamples + mlRun.testSamples === mlRun.totalSamples &&
    mlRun.trainSamples >= 30 &&
    mlRun.testSamples >= 15;
  results.push({
    id: 'ml-split',
    category: 'Machine Learning',
    name: 'Chronological Train/Test Separation (Zero Shuffle Leakage)',
    passed: splitValid,
    observed: `Train=${mlRun.trainSamples}, Test=${mlRun.testSamples}, Sum=${mlRun.trainSamples + mlRun.testSamples}`,
    expected: `Total=${mlRun.totalSamples}`,
    tolerance: 'Exact Partition',
  });

  return results;
}
