export type DataSourceType =
  | 'sample_demonstration'
  | 'uploaded_user_data'
  | 'retrieved_historical'
  | 'live_feed';

export interface OhlcvBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SecuritySeries {
  symbol: string;
  name: string;
  sector: string;
  marketCapPkrBn: number | null; // null when unavailable (e.g., uploaded CSV without fundamentals)
  bars: OhlcvBar[];
  simpleReturns: number[]; // aligned with bars.slice(1)
  logReturns: number[]; // aligned with bars.slice(1)
}

export interface MarketDataset {
  id: string;
  name: string;
  exchange: string;
  currency: string;
  sourceType: DataSourceType;
  sourceLabel: string;
  lastUpdated: string;
  tradingDaysPerYear: number;
  dates: string[];
  securities: SecuritySeries[];
  benchmark: {
    symbol: string;
    name: string;
    bars: OhlcvBar[];
    simpleReturns: number[];
    logReturns: number[];
  };
  missingValuesImputed: number;
  notes: string;
}

export type OptimizationObjective =
  | 'max_sharpe'
  | 'min_variance'
  | 'target_return'
  | 'max_return_lp'
  | 'utility_max'
  | 'multi_objective';

export interface OptimizationConfig {
  objective: OptimizationObjective;
  capital: number;
  riskFreeRate: number; // annualized decimal, e.g. 0.145 for 14.5%
  targetReturn: number; // annualized decimal
  maxAcceptableVolatility: number; // annualized decimal
  riskAversion: number; // A for U = E(R) - (A/2)*sigma^2
  multiObjectiveAlpha: number; // weight on variance vs return [0,1]
  minWeight: number;
  maxWeight: number;
  allowShortSelling: boolean;
  grossLeverageLimit: number;
  sectorCap: number; // max allocation per sector
  transactionCostBps: number; // basis points per unit turnover
  initialWeights?: number[];
}

export interface ConvergencePoint {
  iteration: number;
  objective: number;
  gradNorm: number;
  feasibilityError: number;
}

export interface KktDiagnostics {
  stationarityResidual: number;
  primalFeasibilityError: number;
  complementarySlackness: number;
  dualFeasibilityValid: boolean;
  budgetMultiplierLambda: number;
  targetReturnMultiplierMu: number;
  converged: boolean;
  iterations: number;
  solverMethod: string;
}

export interface SensitivityPoint {
  paramValue: number;
  expectedReturn: number;
  volatility: number;
  sharpeRatio: number;
  weights: number[];
}

export interface OptimizationResult {
  config: OptimizationConfig;
  symbols: string[];
  weights: number[];
  equalWeights: number[];
  expectedReturn: number;
  volatility: number;
  variance: number;
  sharpeRatio: number;
  utility: number;
  turnoverCost: number;
  equalWeightMetrics: {
    expectedReturn: number;
    volatility: number;
    sharpeRatio: number;
  };
  kkt: KktDiagnostics;
  convergenceHistory: ConvergencePoint[];
  sensitivityCurve: SensitivityPoint[];
  sensitivityParamName: string;
  formulaLatex: string;
  interpretation: string;
}

export interface CapmAssetStats {
  symbol: string;
  name: string;
  sector: string;
  annualReturn: number;
  annualVolatility: number;
  beta: number;
  capmExpectedReturn: number;
  alpha: number;
  sharpeRatio: number;
  treynorRatio: number;
}

export interface FrontierPoint {
  expectedReturn: number;
  volatility: number;
  sharpeRatio: number;
  weights: number[];
}

export interface PortfolioMetrics {
  symbols: string[];
  weights: number[];
  expectedReturn: number;
  variance: number;
  volatility: number;
  sharpeRatio: number;
  sortinoRatio: number;
  calmarRatio: number;
  utility: number;
  diversificationRatio: number;
  portfolioBeta: number;
  maxDrawdown: number;
  meanVector: number[];
  covMatrix: number[][];
  corrMatrix: number[][];
  assetStats: CapmAssetStats[];
  gmvp: FrontierPoint;
  tangency: FrontierPoint;
  efficientFrontier: FrontierPoint[];
  twoAssetCurve: FrontierPoint[];
  feasibleCloud: { expectedReturn: number; volatility: number; sharpeRatio: number }[];
  rollingVol21: { date: string; vol: number }[];
  rollingVol63: { date: string; vol: number }[];
  drawdownSeries: { date: string; drawdown: number; equity: number }[];
  portfolioDailyReturns: number[];
}

export type ConfidenceLevel = 0.95 | 0.99 | 0.995;

export interface VarBreakdown {
  confidence: ConfidenceLevel;
  horizonDays: number;
  historicalVarPct: number;
  historicalCvarPct: number;
  parametricVarPct: number;
  parametricCvarPct: number;
  monteCarloVarPct: number;
  monteCarloCvarPct: number;
  historicalVarAmount: number;
  historicalCvarAmount: number;
  parametricVarAmount: number;
  monteCarloVarAmount: number;
  lossDistributionBins: { binStart: number; binEnd: number; count: number; isTail: boolean }[];
}

export type StochasticModelType = 'gbm' | 'abm' | 'euler_maruyama_gbm' | 'heston';

export interface StochasticConfig {
  model: StochasticModelType;
  s0: number;
  mu: number; // drift
  sigma: number; // volatility
  horizonYears: number;
  stepsPerYear: number;
  numPaths: number;
  seed: number;
  // Heston parameters
  kappa: number; // mean reversion speed
  theta: number; // long-run variance
  xi: number; // vol-of-vol
  rho: number; // correlation
  // Option pricing parameters
  strike: number;
  riskFreeRate: number;
}

export interface OptionPricingComparison {
  strike: number;
  maturityYears: number;
  riskFreeRate: number;
  volatility: number;
  bsCall: number;
  bsPut: number;
  mcCall: number;
  mcCallStdErr: number;
  mcPut: number;
  mcPutStdErr: number;
  callDiffAbs: number;
  putDiffAbs: number;
  greeks: {
    deltaCall: number;
    deltaPut: number;
    gamma: number;
    vega: number;
    thetaCall: number;
    rhoCall: number;
  };
}

export interface StochasticResult {
  config: StochasticConfig;
  timeGrid: number[];
  samplePaths: number[][]; // subset of paths for rendering
  wienerPaths: number[][]; // underlying standard Brownian motion paths W(t)
  percentileBands: {
    t: number;
    p05: number;
    p25: number;
    p50: number;
    p75: number;
    p95: number;
    mean: number;
  }[];
  terminalPrices: number[];
  terminalHistogram: { binStart: number; binEnd: number; empiricalDensity: number; theoreticalDensity: number }[];
  convergenceCurve: { nPaths: number; sampleMean: number; theoreticalMean: number; stdError: number }[];
  summaryStats: {
    meanTerminal: number;
    medianTerminal: number;
    stdTerminal: number;
    theoreticalMeanTerminal: number;
    theoreticalStdTerminal: number;
    probProfit: number;
    var95TerminalLossPct: number;
    cvar95TerminalLossPct: number;
    itoConvexityDragAnnual: number;
  };
  optionPricing: OptionPricingComparison;
  simulatedLogReturns: number[];
}

export type MlTaskType =
  | 'return_regression'
  | 'volatility_forecast'
  | 'direction_classification'
  | 'risk_regime_classification';

export interface MlConfig {
  targetSymbol: string;
  task: MlTaskType;
  forecastHorizonDays: number;
  trainRatio: number; // chronological split e.g. 0.75
  walkForwardFolds: number;
  l2Lambda: number; // Ridge regularization
  l1Lambda: number; // Lasso regularization
  nEstimators: number; // RF / GBM trees
  maxDepth: number;
  learningRate: number;
  knnNeighbors: number;
  mlpHiddenSize: number;
  mlpEpochs: number;
}

export interface MlModelMetrics {
  modelId: string;
  modelName: string;
  family: string;
  isBaseline: boolean;
  // Regression metrics (out-of-sample)
  mae?: number;
  mse?: number;
  rmse?: number;
  r2Oos?: number;
  r2InSample?: number;
  // Classification metrics (out-of-sample)
  accuracy?: number;
  precision?: number;
  recall?: number;
  f1?: number;
  rocAuc?: number;
  confusionMatrix?: [[number, number], [number, number]]; // [[TN, FP], [FN, TP]]
  rocCurve?: { fpr: number; tpr: number }[];
  // Overfitting & walk-forward diagnostics
  walkForwardMeanScore: number;
  walkForwardStdScore: number;
  overfittingGap: number;
  // Series for charts
  datesTest: string[];
  actualTest: number[];
  predictedTest: number[];
  residualsTest: number[];
  featureImportances: { feature: string; importance: number }[];
  latestSampleContributions: { feature: string; value: number; contribution: number }[];
  nextForecastValue: number;
  trainTimeMs: number;
}

export interface PcaPoint3D {
  pc1: number;
  pc2: number;
  pc3: number;
  actual: number;
  predicted: number;
  date: string;
}

export interface PcaProjectionResult {
  points: PcaPoint3D[];
  explainedVarianceRatios: [number, number, number];
  cumulativeExplainedPct: number;
  pcLoadings: { pc: string; topFeature: string; loading: number }[];
}

export interface MlRunResult {
  config: MlConfig;
  featureNames: string[];
  totalSamples: number;
  trainSamples: number;
  testSamples: number;
  missingValuesHandled: number;
  models: MlModelMetrics[];
  bestModelId: string;
  beatsBaseline: boolean;
  limitationsNote: string;
  tuningSummary: {
    recommendedL2: number;
    recommendedDepth: number;
    validationMethod: string;
  };
  pcaProjection: PcaProjectionResult;
  allAssetExpectedReturnForecasts: Record<string, { forecastAnnualReturn: number; modelName: string; oosScore: number }>;
  allAssetVolatilityForecasts: Record<string, { forecastAnnualVol: number; modelName: string; oosScore: number }>;
}

export interface IntegratedDecisionResult {
  timestamp: string;
  datasetName: string;
  sourceLabel: string;
  selectedSymbols: string[];
  mlBlendWeight: number; // tau in [0, 1] blending historical/CAPM with ML
  blendedExpectedReturns: number[];
  historicalExpectedReturns: number[];
  mlExpectedReturns: number[];
  mlBestModelsByAsset: Record<string, { modelName: string; oosR2: number; forecastReturn: number }>;
  portfolio: PortfolioMetrics;
  optimization: OptimizationResult;
  stochastic: StochasticResult;
  var95: VarBreakdown;
  var99: VarBreakdown;
  strategyComparison: {
    name: string;
    expectedReturn: number;
    volatility: number;
    sharpeRatio: number;
    var95Amount: number;
    maxDrawdown: number;
    weights: number[];
  }[];
  narrativeJustification: string[];
  modelConfidenceAndLimitations: string[];
}

export interface VerificationTestResult {
  id: string;
  category: string;
  name: string;
  passed: boolean;
  observed: string;
  expected: string;
  tolerance: string;
}

export type NavSectionId =
  | 'executive'
  | 'market'
  | 'optimization'
  | 'portfolio'
  | 'risk'
  | 'stochastic'
  | 'ml'
  | 'integrated'
  | 'reports'
  | 'methodology'
  | 'about'
  | 'workspace';
