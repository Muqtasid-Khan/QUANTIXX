import { Router, type Response } from 'express';
import { buildPsxSampleDataset } from '../../src/data/psxDatasets.ts';
import { runOptimizationEngine } from '../../src/engines/optimizationEngine.ts';
import { analyzePortfolio, computeCovarianceAndCorrelation } from '../../src/engines/portfolioEngine.ts';
import { runStochasticSimulation } from '../../src/engines/stochasticEngine.ts';
import type { OptimizationConfig, StochasticConfig } from '../../src/types/quant.ts';
import { requireFirebaseAuth, type AuthenticatedRequest } from '../middleware/auth.ts';

export const quantRouter = Router();

quantRouter.post('/optimize', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { symbols, config } = (req.body ?? {}) as {
      symbols?: unknown;
      config?: Partial<OptimizationConfig>;
    };

    const dataset = buildPsxSampleDataset(202604);
    const validSymbols = Array.isArray(symbols)
      ? symbols
          .filter((s): s is string => typeof s === 'string')
          .filter((s) => dataset.securities.some((sec) => sec.symbol === s))
          .slice(0, 10)
      : ['OGDC', 'MEBL', 'FFC', 'LUCK', 'SYS', 'HUBC'];

    if (validSymbols.length < 2) {
      res.status(400).json({ error: 'At least 2 valid dataset symbols are required.' });
      return;
    }

    const activeSecs = dataset.securities.filter((s) => validSymbols.includes(s.symbol));
    const { meanVector, covMatrix } = computeCovarianceAndCorrelation(
      activeSecs.map((s) => s.simpleReturns),
      dataset.tradingDaysPerYear
    );

    const safeConfig: OptimizationConfig = {
      objective:
        config?.objective &&
        ['max_sharpe', 'min_variance', 'target_return', 'max_return_lp', 'utility_max', 'multi_objective'].includes(
          config.objective
        )
          ? config.objective
          : 'max_sharpe',
      capital: Math.min(1e10, Math.max(1000, Number(config?.capital) || 10_000_000)),
      riskFreeRate: Math.min(0.4, Math.max(0, Number(config?.riskFreeRate ?? 0.145))),
      targetReturn: Math.min(1.0, Math.max(-0.5, Number(config?.targetReturn ?? 0.24))),
      maxAcceptableVolatility: Math.min(1.5, Math.max(0.05, Number(config?.maxAcceptableVolatility ?? 0.35))),
      riskAversion: Math.min(25, Math.max(0.5, Number(config?.riskAversion ?? 3.5))),
      multiObjectiveAlpha: Math.min(1, Math.max(0, Number(config?.multiObjectiveAlpha ?? 0.5))),
      minWeight: Math.min(0.45, Math.max(-0.5, Number(config?.minWeight ?? 0.05))),
      maxWeight: Math.min(1.0, Math.max(0.1, Number(config?.maxWeight ?? 0.4))),
      allowShortSelling: Boolean(config?.allowShortSelling),
      grossLeverageLimit: Math.min(3.0, Math.max(1.0, Number(config?.grossLeverageLimit ?? 1.5))),
      sectorCap: Math.min(1.0, Math.max(0.15, Number(config?.sectorCap ?? 0.6))),
      transactionCostBps: Math.min(200, Math.max(0, Number(config?.transactionCostBps ?? 10))),
    };

    const optimization = runOptimizationEngine(
      dataset,
      validSymbols,
      meanVector,
      covMatrix,
      safeConfig
    );
    const portfolio = analyzePortfolio({
      dataset,
      selectedSymbols: validSymbols,
      weights: optimization.weights,
      riskFreeRate: safeConfig.riskFreeRate,
      riskAversion: safeConfig.riskAversion,
      twoAssetPair: [0, 1],
    });

    res.json({
      verifiedByServerUid: req.authUser?.uid,
      optimization,
      portfolioSummary: {
        expectedReturn: portfolio.expectedReturn,
        volatility: portfolio.volatility,
        sharpeRatio: portfolio.sharpeRatio,
        diversificationRatio: portfolio.diversificationRatio,
      },
    });
  } catch (err: unknown) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Server optimization calculation failed.',
    });
  }
});

quantRouter.post('/stochastic', requireFirebaseAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = (req.body ?? {}) as Partial<StochasticConfig>;
    const safeConfig: StochasticConfig = {
      model:
        body.model && ['gbm', 'abm', 'euler_maruyama_gbm', 'heston'].includes(body.model)
          ? body.model
          : 'gbm',
      s0: Math.min(1e9, Math.max(1, Number(body.s0) || 1000)),
      mu: Math.min(1.5, Math.max(-0.8, Number(body.mu ?? 0.22))),
      sigma: Math.min(2.0, Math.max(0.01, Number(body.sigma ?? 0.24))),
      horizonYears: Math.min(10, Math.max(0.25, Number(body.horizonYears ?? 1))),
      stepsPerYear: 252,
      numPaths: Math.min(2500, Math.max(100, Math.floor(Number(body.numPaths ?? 1000)))),
      seed: Math.min(999999, Math.max(1, Math.floor(Number(body.seed ?? 2026)))),
      kappa: Math.min(15, Math.max(0.1, Number(body.kappa ?? 2.2))),
      theta: Math.min(1.0, Math.max(0.001, Number(body.theta ?? 0.055))),
      xi: Math.min(2.0, Math.max(0.01, Number(body.xi ?? 0.32))),
      rho: Math.min(0.99, Math.max(-0.99, Number(body.rho ?? -0.45))),
      strike: Math.min(1e9, Math.max(1, Number(body.strike ?? 1050))),
      riskFreeRate: Math.min(0.4, Math.max(0, Number(body.riskFreeRate ?? 0.145))),
    };

    const result = runStochasticSimulation(safeConfig);
    res.json({
      verifiedByServerUid: req.authUser?.uid,
      summaryStats: result.summaryStats,
      optionPricing: result.optionPricing,
    });
  } catch (err: unknown) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Server stochastic simulation failed.',
    });
  }
});
