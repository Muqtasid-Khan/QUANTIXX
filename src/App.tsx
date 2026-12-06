import { Suspense, lazy, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { buildPsxSampleDataset } from './data/psxDatasets';
import { runIntegratedDecisionPipeline } from './engines/integratedEngine';
import { mean, stdDev } from './engines/mathUtils';
import { runMlLaboratory } from './engines/mlEngine';
import { runOptimizationEngine } from './engines/optimizationEngine';
import {
  analyzePortfolio,
  computeCovarianceAndCorrelation,
  computeVarBreakdown,
} from './engines/portfolioEngine';
import { runStochasticSimulation } from './engines/stochasticEngine';
import { runMathematicalVerificationSuite } from './engines/verification';
import {
  saveUserDataset,
  saveUserExperiment,
  saveUserPortfolio,
  saveUserReportRecord,
  type ArtifactId,
  type InteractionTier,
} from './services/workspaceService';
import type {
  ConfidenceLevel,
  MarketDataset,
  MlConfig,
  NavSectionId,
  OptimizationConfig,
  StochasticConfig,
} from './types/quant';
import { AiInterpreterDrawer } from './components/ai/AiInterpreterDrawer';
import type { AuthViewMode } from './components/auth/AuthPortal';
import { CinematicHero } from './components/hero/CinematicHero';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';

const AuthPortal = lazy(() =>
  import('./components/auth/AuthPortal').then((m) => ({ default: m.AuthPortal }))
);
const ExploreGuidedWorkflow = lazy(() =>
  import('./components/modules/ExploreGuidedWorkflow').then((m) => ({
    default: m.ExploreGuidedWorkflow,
  }))
);
const ExecutiveDashboard = lazy(() =>
  import('./components/modules/ExecutiveDashboard').then((m) => ({ default: m.ExecutiveDashboard }))
);
const MarketIntelligence = lazy(() =>
  import('./components/modules/MarketIntelligence').then((m) => ({ default: m.MarketIntelligence }))
);
const OptimizationLab = lazy(() =>
  import('./components/modules/OptimizationLab').then((m) => ({ default: m.OptimizationLab }))
);
const PortfolioTheoryModule = lazy(() =>
  import('./components/modules/PortfolioTheoryModule').then((m) => ({
    default: m.PortfolioTheoryModule,
  }))
);
const RiskManagementModule = lazy(() =>
  import('./components/modules/RiskManagementModule').then((m) => ({
    default: m.RiskManagementModule,
  }))
);
const StochasticSimulationModule = lazy(() =>
  import('./components/modules/StochasticSimulationModule').then((m) => ({
    default: m.StochasticSimulationModule,
  }))
);
const MachineLearningLab = lazy(() =>
  import('./components/modules/MachineLearningLab').then((m) => ({ default: m.MachineLearningLab }))
);
const IntegratedDecisionEngine = lazy(() =>
  import('./components/modules/IntegratedDecisionEngine').then((m) => ({
    default: m.IntegratedDecisionEngine,
  }))
);
const ResearchReports = lazy(() =>
  import('./components/modules/ResearchReports').then((m) => ({ default: m.ResearchReports }))
);
const MethodologyDocs = lazy(() =>
  import('./components/modules/MethodologyDocs').then((m) => ({ default: m.MethodologyDocs }))
);
const AboutQuantix = lazy(() =>
  import('./components/modules/AboutQuantix').then((m) => ({ default: m.AboutQuantix }))
);
const WorkspaceProfileModule = lazy(() =>
  import('./components/modules/WorkspaceProfileModule').then((m) => ({
    default: m.WorkspaceProfileModule,
  }))
);

const ModuleLoadingFallback = () => (
  <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-[#263C52]/70 bg-[#101C2C]/60 p-8">
    <div className="flex flex-col items-center gap-2.5 text-center">
      <div className="h-6 w-6 rounded-full border-2 border-[#C5A66A]/35 border-t-[#C5A66A] animate-spin" />
      <span className="text-xs font-mono text-[#D8DEE5]/70">Loading QUANTIX analytical module…</span>
    </div>
  </div>
);

const INITIAL_SELECTED = ['OGDC', 'MEBL', 'FFC', 'LUCK', 'SYS', 'HUBC'];

export default function App() {
  const { user, authReady, isDemoSandbox, enterDemoSandbox } = useAuth();

  const [interactionTier, setInteractionTier] = useState<InteractionTier>('discover');
  const [activeSection, setActiveSection] = useState<NavSectionId>('executive');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthViewMode | null>(null);
  const [cloudNotice, setCloudNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [workspaceRefreshNonce, setWorkspaceRefreshNonce] = useState(0);

  const [dataset, setDataset] = useState<MarketDataset>(() => buildPsxSampleDataset(202604));
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(INITIAL_SELECTED);

  const [optConfig, setOptConfig] = useState<OptimizationConfig>({
    objective: 'max_sharpe',
    capital: 10_000_000,
    riskFreeRate: 0.145,
    targetReturn: 0.24,
    maxAcceptableVolatility: 0.35,
    riskAversion: 3.5,
    multiObjectiveAlpha: 0.5,
    minWeight: 0.05,
    maxWeight: 0.4,
    allowShortSelling: false,
    grossLeverageLimit: 1.5,
    sectorCap: 0.6,
    transactionCostBps: 10,
  });

  const [customWeights, setCustomWeights] = useState<number[] | null>(null);
  const [twoAssetPair, setTwoAssetPair] = useState<[number, number]>([0, 1]);

  const [varConfidence, setVarConfidence] = useState<ConfidenceLevel>(0.95);
  const [varHorizonDays, setVarHorizonDays] = useState<number>(1);

  const [stochConfig, setStochConfig] = useState<StochasticConfig>({
    model: 'gbm',
    s0: 1000,
    mu: 0.22,
    sigma: 0.24,
    horizonYears: 1,
    stepsPerYear: 252,
    numPaths: 1000,
    seed: 2026,
    kappa: 2.2,
    theta: 0.055,
    xi: 0.32,
    rho: -0.45,
    strike: 1050,
    riskFreeRate: 0.145,
  });

  const [mlConfig, setMlConfig] = useState<MlConfig>({
    targetSymbol: 'MEBL',
    task: 'return_regression',
    forecastHorizonDays: 5,
    trainRatio: 0.75,
    walkForwardFolds: 4,
    l2Lambda: 5,
    l1Lambda: 0.05,
    nEstimators: 16,
    maxDepth: 3,
    learningRate: 0.08,
    knnNeighbors: 7,
    mlpHiddenSize: 10,
    mlpEpochs: 35,
  });

  const [mlBlendWeight, setMlBlendWeight] = useState<number>(0.25);
  const [integratedHorizonYears, setIntegratedHorizonYears] = useState<number>(1);
  const [pipelineNonce, setPipelineNonce] = useState<number>(0);

  const activeSecurities = useMemo(
    () => dataset.securities.filter((s) => selectedSymbols.includes(s.symbol)),
    [dataset, selectedSymbols]
  );

  const { meanVector, covMatrix } = useMemo(
    () =>
      computeCovarianceAndCorrelation(
        activeSecurities.map((s) => s.simpleReturns),
        dataset.tradingDaysPerYear
      ),
    [activeSecurities, dataset.tradingDaysPerYear]
  );

  const optimization = useMemo(
    () =>
      runOptimizationEngine(
        dataset,
        selectedSymbols,
        meanVector,
        covMatrix,
        optConfig
      ),
    [dataset, selectedSymbols, meanVector, covMatrix, optConfig]
  );

  const activeWeights = useMemo(() => {
    if (customWeights && customWeights.length === selectedSymbols.length) {
      return customWeights;
    }
    return optimization.weights;
  }, [customWeights, selectedSymbols.length, optimization.weights]);

  const portfolio = useMemo(
    () =>
      analyzePortfolio({
        dataset,
        selectedSymbols,
        weights: activeWeights,
        riskFreeRate: optConfig.riskFreeRate,
        riskAversion: optConfig.riskAversion,
        twoAssetPair,
      }),
    [dataset, selectedSymbols, activeWeights, optConfig.riskFreeRate, optConfig.riskAversion, twoAssetPair]
  );

  const varBreakdown = useMemo(
    () =>
      computeVarBreakdown(
        portfolio,
        optConfig.capital,
        varConfidence,
        varHorizonDays,
        dataset.tradingDaysPerYear
      ),
    [portfolio, optConfig.capital, varConfidence, varHorizonDays, dataset.tradingDaysPerYear]
  );

  const stochastic = useMemo(() => runStochasticSimulation(stochConfig), [stochConfig]);

  const mlRun = useMemo(
    () => runMlLaboratory(dataset, mlConfig, selectedSymbols),
    [dataset, mlConfig, selectedSymbols]
  );

  const integrated = useMemo(() => {
    void pipelineNonce;
    return runIntegratedDecisionPipeline({
      dataset,
      selectedSymbols,
      optimizationConfig: optConfig,
      mlConfig,
      stochasticHorizonYears: integratedHorizonYears,
      stochasticNumPaths: 1000,
      stochasticSeed: stochConfig.seed,
      mlBlendWeight,
    });
  }, [
    pipelineNonce,
    dataset,
    selectedSymbols,
    optConfig,
    mlConfig,
    integratedHorizonYears,
    stochConfig.seed,
    mlBlendWeight,
  ]);

  const verification = useMemo(
    () => runMathematicalVerificationSuite(dataset, portfolio, optimization, stochastic, mlRun),
    [dataset, portfolio, optimization, stochastic, mlRun]
  );

  const notify = (kind: 'ok' | 'err', text: string) => {
    setCloudNotice({ kind, text });
  };

  const requireSignedInForSave = (): boolean => {
    if (!user) {
      setAuthModalMode('login');
      notify('err', 'Sign in with Google or email to save to your persistent Firestore workspace.');
      return false;
    }
    return true;
  };

  const handleSavePortfolioToCloud = async () => {
    if (!requireSignedInForSave() || !user) return;
    try {
      await saveUserPortfolio(user, {
        name: `${dataset.exchange} ${optimization.config.objective.replace(/_/g, ' ').toUpperCase()} (${portfolio.symbols.length} Assets)`,
        exchange: dataset.exchange,
        sourceLabel: dataset.sourceLabel,
        symbols: portfolio.symbols,
        weights: portfolio.weights,
        expectedReturn: portfolio.expectedReturn,
        volatility: portfolio.volatility,
        sharpeRatio: portfolio.sharpeRatio,
        capital: optConfig.capital,
        notes: `Saved from QUANTIX with Diversification Ratio ${portfolio.diversificationRatio.toFixed(2)}x.`,
      });
      setWorkspaceRefreshNonce((n) => n + 1);
      notify('ok', 'Portfolio allocation persisted to your cloud workspace.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save portfolio.');
    }
  };

  const handleSaveExperimentToCloud = async (artifactId: ArtifactId) => {
    if (!requireSignedInForSave() || !user) return;
    try {
      if (artifactId === 'optimizer') {
        await saveUserExperiment(user, {
          artifactId,
          title: `Optimizer: ${optimization.config.objective.replace(/_/g, ' ')}`,
          datasetName: dataset.name,
          seed: stochConfig.seed,
          primaryMetricLabel: 'Sharpe Ratio',
          primaryMetricValue: optimization.sharpeRatio.toFixed(3),
          summary: `${optimization.kkt.solverMethod}. KKT residual ${optimization.kkt.stationarityResidual.toExponential(1)}. Expected Return ${(optimization.expectedReturn * 100).toFixed(2)}%.`,
          symbols: optimization.symbols,
        });
      } else if (artifactId === 'stochastic') {
        await saveUserExperiment(user, {
          artifactId,
          title: `Stochastic: ${stochConfig.model.toUpperCase()} (${stochConfig.horizonYears}Y)`,
          datasetName: dataset.name,
          seed: stochConfig.seed,
          primaryMetricLabel: 'Median Terminal',
          primaryMetricValue: `${dataset.currency} ${stochastic.summaryStats.medianTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
          summary: `${stochConfig.numPaths} paths, μ=${(stochConfig.mu * 100).toFixed(1)}%, σ=${(stochConfig.sigma * 100).toFixed(1)}%, P(Gain)=${(stochastic.summaryStats.probProfit * 100).toFixed(1)}%.`,
          symbols: [mlConfig.targetSymbol],
        });
      } else if (artifactId === 'ml') {
        const best = mlRun.models.find((m) => m.modelId === mlRun.bestModelId) ?? mlRun.models[0];
        await saveUserExperiment(user, {
          artifactId,
          title: `ML Lab: ${mlConfig.targetSymbol} (${mlConfig.task.replace(/_/g, ' ')})`,
          datasetName: dataset.name,
          seed: stochConfig.seed,
          primaryMetricLabel: best.rocAuc !== undefined ? 'ROC-AUC' : 'OOS R²',
          primaryMetricValue: (best.rocAuc ?? best.r2Oos ?? 0).toFixed(3),
          summary: `Best: ${best.modelName}. ${mlRun.limitationsNote}`,
          symbols: [mlConfig.targetSymbol],
        });
      } else {
        await saveUserExperiment(user, {
          artifactId: 'decision',
          title: `Integrated Decision Strategy (τ=${(mlBlendWeight * 100).toFixed(0)}%)`,
          datasetName: dataset.name,
          seed: stochConfig.seed,
          primaryMetricLabel: 'Portfolio Sharpe',
          primaryMetricValue: integrated.portfolio.sharpeRatio.toFixed(3),
          summary: `Consolidated ${integrated.selectedSymbols.length}-asset decision strategy. E(R) ${(integrated.portfolio.expectedReturn * 100).toFixed(2)}%, Daily 95% VaR ${(integrated.var95.historicalVarPct * 100).toFixed(2)}%.`,
          symbols: integrated.selectedSymbols,
        });
      }
      setWorkspaceRefreshNonce((n) => n + 1);
      notify('ok', 'Reproducible experiment recorded in your cloud ledger.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save experiment.');
    }
  };

  const handleSaveDatasetToCloud = async () => {
    if (!requireSignedInForSave() || !user) return;
    try {
      await saveUserDataset(user, dataset);
      setWorkspaceRefreshNonce((n) => n + 1);
      notify('ok', `Dataset "${dataset.name}" saved to Firestore for cross-session reload.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save dataset.');
    }
  };

  const handleArchiveReport = async (format: 'pdf' | 'csv') => {
    if (!user || !user.emailVerified) return;
    try {
      await saveUserReportRecord(user, {
        title: `QUANTIX ${format.toUpperCase()} Report (${dataset.exchange})`,
        datasetName: dataset.name,
        format,
        sharpeRatio: integrated.portfolio.sharpeRatio,
        expectedReturn: integrated.portfolio.expectedReturn,
        var95Pct: integrated.var95.historicalVarPct,
        summary: `${integrated.selectedSymbols.length} securities analyzed. Verification ${verification.filter((v) => v.passed).length}/${verification.length} invariants passed.`,
      });
      setWorkspaceRefreshNonce((n) => n + 1);
      notify('ok', `Generated ${format.toUpperCase()} report archived in your Workspace Reports Ledger.`);
    } catch {
      // Download already completed locally
    }
  };

  const handleToggleSymbol = (symbol: string) => {
    setCustomWeights(null);
    setSelectedSymbols((prev) => {
      if (prev.includes(symbol)) {
        return prev.length > 2 ? prev.filter((s) => s !== symbol) : prev;
      }
      return [...prev, symbol];
    });
  };

  const handleSelectSymbols = (syms: string[]) => {
    if (syms.length < 2) return;
    setCustomWeights(null);
    setSelectedSymbols(syms);
  };

  const handleUploadDataset = (uploaded: MarketDataset) => {
    setDataset(uploaded);
    const nextSyms = uploaded.securities.slice(0, Math.min(8, uploaded.securities.length)).map((s) => s.symbol);
    setSelectedSymbols(nextSyms);
    setCustomWeights(null);
    setMlConfig((prev) => ({ ...prev, targetSymbol: nextSyms[0] }));
  };

  const handleResetSampleDataset = () => {
    const sample = buildPsxSampleDataset(202604);
    setDataset(sample);
    setSelectedSymbols(INITIAL_SELECTED);
    setCustomWeights(null);
    setMlConfig((prev) => ({ ...prev, targetSymbol: 'MEBL' }));
  };

  const handleCalibrateStochastic = (symbol: string) => {
    const sec = dataset.securities.find((s) => s.symbol === symbol);
    if (!sec) return;
    const lastPrice = sec.bars[sec.bars.length - 1]?.close ?? 100;
    const annMu = mean(sec.simpleReturns) * dataset.tradingDaysPerYear;
    const annSig = stdDev(sec.simpleReturns) * Math.sqrt(dataset.tradingDaysPerYear);
    setStochConfig((prev) => ({
      ...prev,
      s0: Number(lastPrice.toFixed(2)),
      mu: Number(annMu.toFixed(3)),
      sigma: Number(Math.max(0.05, annSig).toFixed(3)),
      strike: Number((lastPrice * 1.05).toFixed(2)),
      theta: Number((annSig * annSig).toFixed(4)),
    }));
  };

  const isPublicAboutRoute = interactionTier === 'research' && activeSection === 'about';
  const showAuthGate =
    interactionTier !== 'discover' && authReady && !user && !isDemoSandbox && !isPublicAboutRoute;

  return (
    <>
      {interactionTier === 'discover' ? (
        <CinematicHero
          integrated={integrated}
          verification={verification}
          currency={dataset.currency}
          onEnterExplore={() => {
            setInteractionTier('explore');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onEnterResearch={(targetSection) => {
            if (targetSection) setActiveSection(targetSection);
            setInteractionTier('research');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenAuth={(mode) => setAuthModalMode(mode)}
        />
      ) : showAuthGate ? (
        <Suspense fallback={<div className="min-h-screen bg-[#0C1624]" />}>
          <AuthPortal
            initialMode={authModalMode ?? 'login'}
            onBackToDiscover={() => setInteractionTier('discover')}
            onContinueSandbox={() => enterDemoSandbox()}
            protectedNotice="QUANTIX Research Workspace & Guided Explore routes are protected. Sign in to persist portfolios, experiments, and datasets, or open the Read-Only Demo Sandbox."
          />
        </Suspense>
      ) : (
        <div className="min-h-screen flex bg-[#0C1624] text-[#F3F0E9] quantix-panel-enter overflow-x-clip">
      <Sidebar
        activeSection={activeSection}
        onSelect={(id) => {
          setInteractionTier('research');
          setActiveSection(id);
        }}
        onShowHero={() => {
          setInteractionTier('discover');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        datasetSourceType={dataset.sourceType}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          activeSection={activeSection}
          interactionTier={interactionTier}
          datasetName={dataset.name}
          selectedCount={selectedSymbols.length}
          capital={optConfig.capital}
          currency={dataset.currency}
          onSelectTier={(tier) => {
            setInteractionTier(tier);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onRunIntegrated={() => {
            setPipelineNonce((n) => n + 1);
            setCustomWeights(null);
            setInteractionTier('research');
            setActiveSection('integrated');
          }}
          onOpenAiDrawer={() => setAiDrawerOpen(true)}
          onOpenAuthModal={() => setAuthModalMode('login')}
          onOpenWorkspace={() => {
            setInteractionTier('research');
            setActiveSection('workspace');
          }}
        />

        {cloudNotice && (
          <div className="px-4 sm:px-6 lg:px-8 pt-3 max-w-[1440px] w-full mx-auto">
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs flex items-center justify-between gap-3 ${
                cloudNotice.kind === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                  : 'border-[#C5A66A]/45 bg-[#16263A] text-[#F3F0E9]'
              }`}
            >
              <span>{cloudNotice.text}</span>
              <button
                type="button"
                onClick={() => setCloudNotice(null)}
                className="text-[#D8DEE5]/60 hover:text-[#F3F0E9]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 max-w-[1440px] w-full mx-auto">
          <Suspense fallback={<ModuleLoadingFallback />}>
          {interactionTier === 'explore' ? (
            <ExploreGuidedWorkflow
              dataset={dataset}
              optConfig={optConfig}
              mlConfig={mlConfig}
              stochConfig={stochConfig}
              mlRun={mlRun}
              integrated={integrated}
              mlBlendWeight={mlBlendWeight}
              onChangeOptConfig={(next) => {
                setOptConfig(next);
                setCustomWeights(null);
              }}
              onChangeMlBlendWeight={setMlBlendWeight}
              onChangeStochHorizon={setIntegratedHorizonYears}
              onOpenResearchSection={(sec) => {
                setInteractionTier('research');
                setActiveSection(sec);
              }}
              onSavePortfolio={() => void handleSavePortfolioToCloud()}
            />
          ) : (
            <>
              {activeSection === 'executive' && (
                <ExecutiveDashboard
                  dataset={dataset}
                  portfolio={portfolio}
                  optimization={optimization}
                  var95={varBreakdown}
                  stochastic={stochastic}
                  mlRun={mlRun}
                  integrated={integrated}
                  onNavigate={setActiveSection}
                />
              )}

              {activeSection === 'market' && (
                <MarketIntelligence
                  dataset={dataset}
                  selectedSymbols={selectedSymbols}
                  onToggleSymbol={handleToggleSymbol}
                  onSelectSymbols={handleSelectSymbols}
                  onUploadDataset={handleUploadDataset}
                  onResetSampleDataset={handleResetSampleDataset}
                  onSaveDatasetToCloud={() => void handleSaveDatasetToCloud()}
                />
              )}

              {activeSection === 'optimization' && (
                <OptimizationLab
                  config={optConfig}
                  result={optimization}
                  currency={dataset.currency}
                  onChangeConfig={(next) => {
                    setOptConfig(next);
                    setCustomWeights(null);
                  }}
                  onApplyWeightsToPortfolio={(w) => {
                    setCustomWeights(w);
                    setActiveSection('portfolio');
                  }}
                  onSaveExperiment={() => void handleSaveExperimentToCloud('optimizer')}
                />
              )}

              {activeSection === 'portfolio' && (
                <PortfolioTheoryModule
                  portfolio={portfolio}
                  weights={activeWeights}
                  riskFreeRate={optConfig.riskFreeRate}
                  riskAversion={optConfig.riskAversion}
                  twoAssetPair={twoAssetPair}
                  onChangeWeights={(w) => setCustomWeights(w)}
                  onChangeRiskAversion={(a) => setOptConfig((prev) => ({ ...prev, riskAversion: a }))}
                  onChangeTwoAssetPair={setTwoAssetPair}
                  onApplyPreset={(preset) => {
                    if (preset === 'equal') {
                      setCustomWeights(new Array<number>(selectedSymbols.length).fill(1 / selectedSymbols.length));
                    } else if (preset === 'gmvp') {
                      setCustomWeights(portfolio.gmvp.weights);
                    } else {
                      setCustomWeights(portfolio.tangency.weights);
                    }
                  }}
                  onSavePortfolio={() => void handleSavePortfolioToCloud()}
                />
              )}

              {activeSection === 'risk' && (
                <RiskManagementModule
                  portfolio={portfolio}
                  varBreakdown={varBreakdown}
                  confidence={varConfidence}
                  horizonDays={varHorizonDays}
                  capital={optConfig.capital}
                  currency={dataset.currency}
                  onChangeConfidence={setVarConfidence}
                  onChangeHorizon={setVarHorizonDays}
                />
              )}

              {activeSection === 'stochastic' && (
                <StochasticSimulationModule
                  config={stochConfig}
                  result={stochastic}
                  dataset={dataset}
                  onChangeConfig={setStochConfig}
                  onCalibrateFromSecurity={handleCalibrateStochastic}
                  onSaveExperiment={() => void handleSaveExperimentToCloud('stochastic')}
                />
              )}

              {activeSection === 'ml' && (
                <MachineLearningLab
                  dataset={dataset}
                  config={mlConfig}
                  result={mlRun}
                  onChangeConfig={setMlConfig}
                  onSaveExperiment={() => void handleSaveExperimentToCloud('ml')}
                />
              )}

              {activeSection === 'integrated' && (
                <IntegratedDecisionEngine
                  integrated={integrated}
                  mlBlendWeight={mlBlendWeight}
                  stochasticHorizonYears={integratedHorizonYears}
                  currency={dataset.currency}
                  onChangeMlBlendWeight={setMlBlendWeight}
                  onChangeHorizon={setIntegratedHorizonYears}
                  onRecompute={() => setPipelineNonce((n) => n + 1)}
                  onNavigate={setActiveSection}
                  onSaveExperiment={() => void handleSaveExperimentToCloud('decision')}
                />
              )}

              {activeSection === 'reports' && (
                <ResearchReports
                  dataset={dataset}
                  integrated={integrated}
                  mlRun={mlRun}
                  verification={verification}
                  onArchiveReport={(fmt) => void handleArchiveReport(fmt)}
                />
              )}

              {activeSection === 'methodology' && (
                <MethodologyDocs
                  verification={verification}
                  onRerunVerification={() => setPipelineNonce((n) => n + 1)}
                />
              )}

              {activeSection === 'about' && (
                <AboutQuantix
                  dataset={dataset}
                  onNavigate={(id) => {
                    setInteractionTier('research');
                    setActiveSection(id);
                  }}
                />
              )}

              {activeSection === 'workspace' && (
                <WorkspaceProfileModule
                  refreshNonce={workspaceRefreshNonce}
                  onLoadPortfolioWeights={(syms, weights, cap) => {
                    const validSyms = syms.filter((s) =>
                      dataset.securities.some((sec) => sec.symbol === s)
                    );
                    if (validSyms.length >= 2) {
                      setSelectedSymbols(validSyms);
                      setCustomWeights(
                        validSyms.length === weights.length ? weights : null
                      );
                      setOptConfig((prev) => ({ ...prev, capital: cap }));
                      setActiveSection('portfolio');
                      notify('ok', 'Loaded saved portfolio allocation into Portfolio Intelligence.');
                    } else {
                      notify('err', 'Saved portfolio symbols do not match the currently loaded dataset.');
                    }
                  }}
                  onLoadCloudDataset={(ds) => {
                    handleUploadDataset(ds);
                    setActiveSection('market');
                    notify('ok', `Restored cloud dataset "${ds.name}".`);
                  }}
                />
              )}
            </>
          )}
          </Suspense>
        </main>

        <footer className="border-t border-[#263C52]/80 bg-[#0A1320] px-4 sm:px-6 lg:px-8 pt-4 pb-20 sm:pb-4 text-[11px] text-[#D8DEE5]/60">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-[#F3F0E9] font-medium">QUANTIX</span> — Quantitative Investment
              Intelligence Platform ·{' '}
              <span>Integrated Quantitative Finance &amp; Investment Decision Support System</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <span>Developed by Muqtasid Khan</span>
              <button
                type="button"
                onClick={() => {
                  setInteractionTier('research');
                  setActiveSection('about');
                }}
                className="text-[#C5A66A] hover:underline font-medium"
              >
                About QUANTIX
              </button>
              <button
                type="button"
                onClick={() => {
                  setInteractionTier('research');
                  setActiveSection('methodology');
                }}
                className="hover:text-[#F3F0E9]"
              >
                Methodology &amp; Docs
              </button>
            </div>
          </div>
        </footer>
      </div>
        </div>
      )}

      <AiInterpreterDrawer
        open={aiDrawerOpen}
        onOpen={() => setAiDrawerOpen(true)}
        onClose={() => setAiDrawerOpen(false)}
        onOpenAuth={(mode) => setAuthModalMode(mode)}
        integrated={integrated}
        mlRun={mlRun}
      />

      {authModalMode && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-3 sm:p-4 overflow-y-auto">
          <div className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl">
            <button
              type="button"
              onClick={() => setAuthModalMode(null)}
              className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-[#D8DEE5]/70 hover:text-[#F3F0E9]"
              aria-label="Close authentication modal"
            >
              <X className="h-4 w-4" />
            </button>
            <Suspense fallback={<ModuleLoadingFallback />}>
              <AuthPortal
                isModal
                initialMode={authModalMode}
                onSuccess={() => {
                  setAuthModalMode(null);
                  if (!aiDrawerOpen && interactionTier === 'discover') {
                    setInteractionTier('explore');
                  }
                }}
              />
            </Suspense>
          </div>
        </div>
      )}
    </>
  );
}
