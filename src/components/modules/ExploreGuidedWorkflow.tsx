import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Layers, ShieldAlert, Sliders, TrendingUp } from 'lucide-react';
import type {
  IntegratedDecisionResult,
  MarketDataset,
  MlConfig,
  MlRunResult,
  NavSectionId,
  OptimizationConfig,
  OptimizationObjective,
  StochasticConfig,
} from '../../types/quant';

interface ExploreGuidedWorkflowProps {
  dataset: MarketDataset;
  optConfig: OptimizationConfig;
  mlConfig: MlConfig;
  stochConfig: StochasticConfig;
  mlRun: MlRunResult;
  integrated: IntegratedDecisionResult;
  mlBlendWeight: number;
  onChangeOptConfig: (next: OptimizationConfig) => void;
  onChangeMlBlendWeight: (tau: number) => void;
  onChangeStochHorizon: (years: number) => void;
  onOpenResearchSection: (id: NavSectionId) => void;
  onSavePortfolio?: () => void;
}

const GUIDE_STEPS = [
  {
    id: 1,
    artifact: '01 · Objective & Universe',
    title: 'Define Your Investment Mandate',
    summary:
      'Choose a clear portfolio priority without configuring complex solver tolerances.',
  },
  {
    id: 2,
    artifact: '02 · Predictive Signals',
    title: 'Screen Machine Learning Views',
    summary:
      'Control how much weight out-of-sample Machine Learning forecasts receive alongside historical equilibrium.',
  },
  {
    id: 3,
    artifact: '03 · Portfolio Balance',
    title: 'Review Optimal Allocation & Diversification',
    summary:
      'Compare the mathematically optimized allocation against an equal-weighted benchmark.',
  },
  {
    id: 4,
    artifact: '04 · Future Uncertainty',
    title: 'Simulate Market Paths & Downside Risk',
    summary:
      'Inspect 1,000 Monte Carlo wealth trajectories and worst-case daily Value at Risk.',
  },
  {
    id: 5,
    artifact: '05 · Decision Intelligence',
    title: 'Confirm, Save & Export Strategy',
    summary:
      'Review the integrated strategy justification, save to your cloud workspace, or jump into Research mode.',
  },
];

export const ExploreGuidedWorkflow: React.FC<ExploreGuidedWorkflowProps> = ({
  dataset,
  optConfig,
  mlRun,
  integrated,
  mlBlendWeight,
  onChangeOptConfig,
  onChangeMlBlendWeight,
  onChangeStochHorizon,
  onOpenResearchSection,
  onSavePortfolio,
}) => {
  const [step, setStep] = useState(1);

  const selectGoalPreset = (objective: OptimizationObjective, maxWeight: number) => {
    onChangeOptConfig({
      ...optConfig,
      objective,
      maxWeight,
    });
  };

  const bestMl = mlRun.models.find((m) => m.modelId === mlRun.bestModelId) ?? mlRun.models[0];

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Guided Mode Progress Strip */}
      <div className="rounded-xl border border-[#C5A66A]/35 bg-[#101C2C] p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-mono text-[#C5A66A]">
              EXPLORE MODE — GUIDED QUANTITATIVE WORKFLOW
            </div>
            <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-[#F3F0E9]">
              Step-by-Step Decision Intelligence
            </h2>
            <p className="text-xs text-[#D8DEE5]/80">
              Follow five plain-English stages powered by all four mathematical engines on {dataset.name}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenResearchSection('executive')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#16263A] px-3.5 py-2 text-xs font-medium text-[#F3F0E9] hover:border-[#C5A66A] transition-colors"
          >
            <Compass className="h-3.5 w-3.5 text-[#C5A66A]" />
            <span>Switch to Full Research Terminal</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {GUIDE_STEPS.map((s) => {
            const active = step === s.id;
            const completed = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`min-w-0 rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? 'border-[#C5A66A] bg-[#1A2B42] text-[#F3F0E9]'
                    : completed
                    ? 'border-emerald-500/40 bg-[#122431] text-[#D8DEE5]'
                    : 'border-[#263C52] bg-[#0B1523] text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#C5A66A]">
                  <span className="truncate">{s.artifact}</span>
                  {completed && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
                </div>
                <div className="text-xs font-semibold mt-1 leading-snug">{s.title}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Stage Workspace */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-6 space-y-6">
        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
                1. Choose Your Portfolio Goal & Capital
              </h3>
              <p className="text-xs text-[#D8DEE5]/80">
                Select an optimization mandate. QUANTIX translates your choice into constrained mathematical programming.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  id: 'min_variance' as const,
                  title: 'Capital Preservation (Min Variance)',
                  desc: 'Minimizes total portfolio volatility σp² subject to diversification caps.',
                  cap: 0.3,
                  icon: ShieldAlert,
                },
                {
                  id: 'max_sharpe' as const,
                  title: 'Balanced Efficiency (Max Sharpe)',
                  desc: 'Maximizes excess return per unit of volatility along the Capital Market Line.',
                  cap: 0.4,
                  icon: Sliders,
                },
                {
                  id: 'max_return_lp' as const,
                  title: 'Return Tilted (Constrained LP)',
                  desc: 'Prioritizes highest expected return assets within box and sector constraints.',
                  cap: 0.45,
                  icon: TrendingUp,
                },
              ].map((preset) => {
                const Icon = preset.icon;
                const active = optConfig.objective === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectGoalPreset(preset.id, preset.cap)}
                    className={`rounded-xl border p-4 text-left space-y-2 transition-colors ${
                      active
                        ? 'border-[#C5A66A] bg-[#1A2C44]'
                        : 'border-[#263C52] bg-[#0B1523] hover:border-[#C5A66A]/50'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#C5A66A]" />
                    <div className="text-sm font-semibold text-[#F3F0E9]">{preset.title}</div>
                    <p className="text-xs text-[#D8DEE5]/75 leading-relaxed">{preset.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="max-w-sm space-y-1.5 text-xs">
              <label className="block text-[#D8DEE5]">Initial Investment Capital ({dataset.currency})</label>
              <input
                type="number"
                min={10000}
                step={500000}
                value={optConfig.capital}
                onChange={(e) =>
                  onChangeOptConfig({
                    ...optConfig,
                    capital: Math.max(10000, Number(e.target.value) || 10_000_000),
                  })
                }
                className="w-full rounded-lg border border-[#263C52] bg-[#0B1523] px-3 py-2 font-mono text-[#F3F0E9]"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
                2. Predictive Machine Learning View Screening
              </h3>
              <p className="text-xs text-[#D8DEE5]/80">
                QUANTIX evaluates 10+ chronological ML models on unseen data before letting predictions influence portfolio weights.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
                <div className="text-xs font-mono text-[#C5A66A]">OOS Validation Audit ({mlRun.config.targetSymbol})</div>
                <div className="text-sm font-semibold text-[#F3F0E9]">{bestMl.modelName}</div>
                <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">{mlRun.limitationsNote}</p>
                <button
                  type="button"
                  onClick={() => onOpenResearchSection('ml')}
                  className="text-xs font-semibold text-[#C5A66A] hover:underline"
                >
                  Inspect Full ML Benchmark & 3D PCA →
                </button>
              </div>

              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-[#D8DEE5]">ML View Blend Weight (τ)</span>
                  <span className="font-mono text-[#C5A66A]">{(mlBlendWeight * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={mlBlendWeight}
                  onChange={(e) => onChangeMlBlendWeight(Number(e.target.value))}
                  className="w-full accent-[#C5A66A]"
                />
                <p className="text-[11px] text-[#D8DEE5]/70 leading-relaxed">
                  At 0%, optimization relies purely on historical equilibrium returns. Higher τ shifts expected return priors toward out-of-sample ML views.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
                  3. Recommended Capital Allocation
                </h3>
                <p className="text-xs text-[#D8DEE5]/80">
                  Diversification Ratio {integrated.portfolio.diversificationRatio.toFixed(2)}x · Portfolio Sharpe{' '}
                  {integrated.portfolio.sharpeRatio.toFixed(3)} vs Equal-Weight{' '}
                  {integrated.optimization.equalWeightMetrics.sharpeRatio.toFixed(3)}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenResearchSection('portfolio')}
                className="text-xs font-semibold text-[#C5A66A] hover:underline"
              >
                Open 3D Efficient Frontier & Network →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
              {integrated.selectedSymbols.map((sym, i) => (
                <div key={sym} className="rounded-xl border border-[#263C52] bg-[#0B1523] p-3.5 space-y-1">
                  <div className="font-mono text-xs font-semibold text-[#C5A66A]">{sym}</div>
                  <div className="font-mono text-xl font-semibold text-[#F3F0E9] tabular-nums">
                    {(integrated.optimization.weights[i] * 100).toFixed(1)}%
                  </div>
                  <div className="font-mono text-[11px] text-[#D8DEE5]/70">
                    {dataset.currency}{' '}
                    {(integrated.optimization.weights[i] * optConfig.capital).toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
                  4. Future Scenarios & Downside Protection
                </h3>
                <p className="text-xs text-[#D8DEE5]/80">
                  Seeded Geometric Brownian Motion simulates 1,000 forward trajectories alongside Value at Risk.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenResearchSection('stochastic')}
                className="text-xs font-semibold text-[#C5A66A] hover:underline"
              >
                Explore 3D Stochastic Paths & Options →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-1">
                <div className="text-[11px] text-[#D8DEE5]/70">Simulation Horizon</div>
                <select
                  value={integrated.stochastic.config.horizonYears}
                  onChange={(e) => onChangeStochHorizon(Number(e.target.value))}
                  className="mt-1 w-full rounded border border-[#263C52] bg-[#101C2C] px-2.5 py-1.5 text-xs font-mono text-[#F3F0E9]"
                >
                  {[0.5, 1, 2, 3, 5].map((y) => (
                    <option key={y} value={y}>
                      {y} Year{y > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-1">
                <div className="text-[11px] text-[#D8DEE5]/70">Median Terminal Capital</div>
                <div className="font-mono text-lg font-semibold text-[#F3F0E9] tabular-nums">
                  {dataset.currency}{' '}
                  {integrated.stochastic.summaryStats.medianTerminal.toLocaleString(undefined, {
                    maximumFractionDigits: 0,
                  })}
                </div>
              </div>
              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-1">
                <div className="text-[11px] text-[#D8DEE5]/70">Probability of Gain</div>
                <div className="font-mono text-lg font-semibold text-emerald-400 tabular-nums">
                  {(integrated.stochastic.summaryStats.probProfit * 100).toFixed(1)}%
                </div>
              </div>
              <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-1">
                <div className="text-[11px] text-[#D8DEE5]/70">Daily 95% VaR</div>
                <div className="font-mono text-lg font-semibold text-[#C5A66A] tabular-nums">
                  {(integrated.var95.historicalVarPct * 100).toFixed(2)}%
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
                5. Consolidated Investment Decision Summary
              </h3>
              <p className="text-xs text-[#D8DEE5]/80">
                Review the automated rationale, save this portfolio to your personal workspace, or generate a 14-section academic PDF report.
              </p>
            </div>

            <div className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-2 text-xs text-[#D8DEE5] leading-relaxed">
              {integrated.narrativeJustification.map((line, i) => (
                <div key={i}>• {line}</div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {onSavePortfolio && (
                <button
                  type="button"
                  onClick={onSavePortfolio}
                  className="rounded-lg bg-[#C5A66A] px-4 py-2.5 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors"
                >
                  Save Strategy to Cloud Workspace
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenResearchSection('integrated')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-4 py-2.5 text-xs font-semibold text-[#F3F0E9] hover:border-[#C5A66A]"
              >
                <Layers className="h-3.5 w-3.5 text-[#C5A66A]" />
                <span>Inspect Full Artifact 05</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenResearchSection('reports')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-4 py-2.5 text-xs font-medium text-[#D8DEE5] hover:text-[#F3F0E9]"
              >
                <span>Open Report Exporter</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#263C52]">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="rounded-lg border border-[#263C52] px-3.5 sm:px-4 py-2 text-xs font-medium text-[#D8DEE5] hover:text-[#F3F0E9] disabled:opacity-40 whitespace-nowrap"
          >
            Previous Step
          </button>
          <span className="text-[11px] font-mono text-[#D8DEE5]/60">Stage {step} of 5</span>
          <button
            type="button"
            disabled={step === 5}
            onClick={() => setStep((s) => Math.min(5, s + 1))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#263C52] px-3.5 sm:px-4 py-2 text-xs font-semibold text-[#F3F0E9] hover:bg-[#314E6B] disabled:opacity-40 whitespace-nowrap"
          >
            <span>Next Step</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
