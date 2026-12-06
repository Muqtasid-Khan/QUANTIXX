import type {
  OptionPricingComparison,
  StochasticConfig,
  StochasticResult,
} from '../types/quant.ts';
import {
  createRng,
  mean,
  normalCdf,
  normalPdf,
  quantile,
  sampleNormal,
  stdDev,
} from './mathUtils.ts';

export function computeBlackScholesAndMcOption(
  s0: number,
  strike: number,
  T: number,
  r: number,
  sigma: number,
  numMcPaths = 4000,
  seed = 777
): OptionPricingComparison {
  const safeT = Math.max(1e-4, T);
  const safeSig = Math.max(1e-4, sigma);
  const sqrtT = Math.sqrt(safeT);

  const d1 = (Math.log(s0 / strike) + (r + 0.5 * safeSig * safeSig) * safeT) / (safeSig * sqrtT);
  const d2 = d1 - safeSig * sqrtT;
  const disc = Math.exp(-r * safeT);

  const bsCall = s0 * normalCdf(d1) - strike * disc * normalCdf(d2);
  const bsPut = strike * disc * normalCdf(-d2) - s0 * normalCdf(-d1);

  const deltaCall = normalCdf(d1);
  const deltaPut = deltaCall - 1;
  const gamma = normalPdf(d1) / (s0 * safeSig * sqrtT);
  const vega = s0 * normalPdf(d1) * sqrtT * 0.01; // per 1% vol change
  const thetaCall =
    (-(s0 * normalPdf(d1) * safeSig) / (2 * sqrtT) - r * strike * disc * normalCdf(d2)) / 365;
  const rhoCall = (strike * safeT * disc * normalCdf(d2)) * 0.01;

  // Risk-neutral Monte Carlo with antithetic variates for variance reduction
  const rng = createRng(seed);
  const halfPaths = Math.max(100, Math.floor(numMcPaths / 2));
  const callPayoffs: number[] = [];
  const putPayoffs: number[] = [];
  const drift = (r - 0.5 * safeSig * safeSig) * safeT;
  const diff = safeSig * sqrtT;

  for (let i = 0; i < halfPaths; i++) {
    const z = sampleNormal(rng);
    const sPos = s0 * Math.exp(drift + diff * z);
    const sNeg = s0 * Math.exp(drift - diff * z);

    const cAvg = 0.5 * disc * (Math.max(0, sPos - strike) + Math.max(0, sNeg - strike));
    const pAvg = 0.5 * disc * (Math.max(0, strike - sPos) + Math.max(0, strike - sNeg));
    callPayoffs.push(cAvg);
    putPayoffs.push(pAvg);
  }

  const mcCall = mean(callPayoffs);
  const mcPut = mean(putPayoffs);
  const mcCallStdErr = stdDev(callPayoffs) / Math.sqrt(halfPaths);
  const mcPutStdErr = stdDev(putPayoffs) / Math.sqrt(halfPaths);

  return {
    strike,
    maturityYears: safeT,
    riskFreeRate: r,
    volatility: safeSig,
    bsCall,
    bsPut,
    mcCall,
    mcCallStdErr,
    mcPut,
    mcPutStdErr,
    callDiffAbs: Math.abs(bsCall - mcCall),
    putDiffAbs: Math.abs(bsPut - mcPut),
    greeks: {
      deltaCall,
      deltaPut,
      gamma,
      vega,
      thetaCall,
      rhoCall,
    },
  };
}

export function runStochasticSimulation(config: StochasticConfig): StochasticResult {
  const rng = createRng(config.seed);
  const totalSteps = Math.max(10, Math.round(config.horizonYears * config.stepsPerYear));
  const dt = config.horizonYears / totalSteps;
  const sqrtDt = Math.sqrt(dt);
  const numPaths = Math.min(2500, Math.max(50, config.numPaths));

  const timeGrid = Array.from({ length: totalSteps + 1 }, (_, k) => Number((k * dt).toFixed(4)));
  const maxRenderPaths = Math.min(25, numPaths);
  const samplePaths: number[][] = [];
  const wienerPaths: number[][] = [];

  // Store values across all paths at each time step for exact percentile bands
  const stepSnapshots: number[][] = Array.from({ length: totalSteps + 1 }, () => new Array<number>(numPaths));
  const terminalPrices = new Array<number>(numPaths);
  const simulatedLogReturns: number[] = [];

  for (let p = 0; p < numPaths; p++) {
    let s = config.s0;
    let w = 0;
    let v = config.sigma * config.sigma; // initial variance for Heston
    const pathArr = p < maxRenderPaths ? [s] : null;
    const wArr = p < maxRenderPaths ? [0] : null;
    stepSnapshots[0][p] = s;

    for (let t = 1; t <= totalSteps; t++) {
      const z1 = sampleNormal(rng);
      const z2Indep = sampleNormal(rng);
      const z2 = config.rho * z1 + Math.sqrt(Math.max(0, 1 - config.rho * config.rho)) * z2Indep;
      w += sqrtDt * z1;

      const prevS = s;
      if (config.model === 'abm') {
        // Arithmetic Brownian Motion: dS = mu*S0*dt + sigma*S0*dW
        s = Math.max(1e-4, s + config.mu * config.s0 * dt + config.sigma * config.s0 * sqrtDt * z1);
      } else if (config.model === 'euler_maruyama_gbm') {
        // First-order Euler-Maruyama discretization: S_{t+dt} = S_t (1 + mu*dt + sigma*sqrt(dt)*Z)
        s = Math.max(1e-4, s * (1 + config.mu * dt + config.sigma * sqrtDt * z1));
      } else if (config.model === 'heston') {
        // Full truncation Heston stochastic volatility
        const vPos = Math.max(0, v);
        const sqrtV = Math.sqrt(vPos);
        s = s * Math.exp((config.mu - 0.5 * vPos) * dt + sqrtV * sqrtDt * z1);
        v = Math.max(
          1e-6,
          v + config.kappa * (config.theta - vPos) * dt + config.xi * sqrtV * sqrtDt * z2
        );
      } else {
        // Exact Itô log-Euler Geometric Brownian Motion
        s = s * Math.exp((config.mu - 0.5 * config.sigma * config.sigma) * dt + config.sigma * sqrtDt * z1);
      }

      if (p < 10 && prevS > 0 && s > 0) {
        simulatedLogReturns.push(Math.log(s / prevS));
      }

      stepSnapshots[t][p] = s;
      if (pathArr) pathArr.push(s);
      if (wArr) wArr.push(w);
    }

    terminalPrices[p] = s;
    if (pathArr) samplePaths.push(pathArr);
    if (wArr) wienerPaths.push(wArr);
  }

  // Percentile Bands
  const percentileBands = timeGrid.map((t, stepIdx) => {
    const sorted = stepSnapshots[stepIdx].slice().sort((a, b) => a - b);
    return {
      t,
      p05: quantile(sorted, 0.05),
      p25: quantile(sorted, 0.25),
      p50: quantile(sorted, 0.5),
      p75: quantile(sorted, 0.75),
      p95: quantile(sorted, 0.95),
      mean: mean(sorted),
    };
  });

  // Theoretical GBM mean and std
  const theoreticalMeanTerminal =
    config.model === 'abm'
      ? config.s0 * (1 + config.mu * config.horizonYears)
      : config.s0 * Math.exp(config.mu * config.horizonYears);

  const theoreticalStdTerminal =
    config.model === 'abm'
      ? config.s0 * config.sigma * Math.sqrt(config.horizonYears)
      : config.s0 *
        Math.exp(config.mu * config.horizonYears) *
        Math.sqrt(Math.exp(config.sigma * config.sigma * config.horizonYears) - 1);

  // Terminal histogram vs theoretical Log-Normal density
  const sortedTerminal = terminalPrices.slice().sort((a, b) => a - b);
  const p01 = quantile(sortedTerminal, 0.01);
  const p99 = quantile(sortedTerminal, 0.99);
  const numBins = 26;
  const binWidth = Math.max(1e-4, (p99 - p01) / numBins);
  const logMean = Math.log(config.s0) + (config.mu - 0.5 * config.sigma * config.sigma) * config.horizonYears;
  const logStd = Math.max(1e-4, config.sigma * Math.sqrt(config.horizonYears));

  const terminalHistogram = Array.from({ length: numBins }, (_, b) => {
    const binStart = p01 + b * binWidth;
    const binEnd = binStart + binWidth;
    const mid = 0.5 * (binStart + binEnd);
    const count = sortedTerminal.filter((v) =>
      b === numBins - 1 ? v >= binStart && v <= binEnd : v >= binStart && v < binEnd
    ).length;
    const empiricalDensity = count / (numPaths * binWidth);
    const theoreticalDensity =
      mid > 0
        ? Math.exp(-0.5 * Math.pow((Math.log(mid) - logMean) / logStd, 2)) /
          (mid * logStd * Math.sqrt(2 * Math.PI))
        : 0;
    return { binStart, binEnd, empiricalDensity, theoreticalDensity };
  });

  // Monte Carlo convergence curve
  const checkpoints = [20, 50, 100, 200, 350, 500, 750, 1000, 1500, numPaths].filter(
    (n, idx, arr) => n <= numPaths && arr.indexOf(n) === idx
  );
  const convergenceCurve = checkpoints.map((n) => {
    const subset = terminalPrices.slice(0, n);
    return {
      nPaths: n,
      sampleMean: mean(subset),
      theoreticalMean: theoreticalMeanTerminal,
      stdError: stdDev(subset) / Math.sqrt(n),
    };
  });

  const meanTerminal = mean(terminalPrices);
  const medianTerminal = quantile(sortedTerminal, 0.5);
  const stdTerminal = stdDev(terminalPrices);
  const probProfit = terminalPrices.filter((v) => v > config.s0).length / numPaths;

  // Terminal VaR / CVaR in loss % relative to S0
  const terminalLossesPct = terminalPrices.map((v) => (config.s0 - v) / config.s0).sort((a, b) => a - b);
  const var95TerminalLossPct = Math.max(0, quantile(terminalLossesPct, 0.95));
  const tailLosses = terminalLossesPct.slice(Math.floor(numPaths * 0.95));
  const cvar95TerminalLossPct = tailLosses.length > 0 ? Math.max(0, mean(tailLosses)) : var95TerminalLossPct;

  const optionPricing = computeBlackScholesAndMcOption(
    config.s0,
    config.strike,
    config.horizonYears,
    config.riskFreeRate,
    config.sigma,
    Math.max(2000, numPaths * 2),
    config.seed + 101
  );

  return {
    config,
    timeGrid,
    samplePaths,
    wienerPaths,
    percentileBands,
    terminalPrices,
    terminalHistogram,
    convergenceCurve,
    summaryStats: {
      meanTerminal,
      medianTerminal,
      stdTerminal,
      theoreticalMeanTerminal,
      theoreticalStdTerminal,
      probProfit,
      var95TerminalLossPct,
      cvar95TerminalLossPct,
      itoConvexityDragAnnual: 0.5 * config.sigma * config.sigma,
    },
    optionPricing,
    simulatedLogReturns,
  };
}
