import React from 'react';
import { BookmarkPlus, RefreshCw } from 'lucide-react';
import type { IntegratedDecisionResult, NavSectionId } from '../../types/quant';
import { HorizontalBarChart, StochasticPathsChart } from '../charts/QuantCharts';
import { ExplainabilityPanel } from '../common/ExplainabilityPanel';

interface IntegratedDecisionEngineProps {
  integrated: IntegratedDecisionResult;
  mlBlendWeight: number;
  stochasticHorizonYears: number;
  currency: string;
  onChangeMlBlendWeight: (tau: number) => void;
  onChangeHorizon: (years: number) => void;
  onRecompute: () => void;
  onNavigate: (id: NavSectionId) => void;
  onSaveExperiment?: () => void;
}

export const IntegratedDecisionEngine: React.FC<IntegratedDecisionEngineProps> = ({
  integrated,
  mlBlendWeight,
  stochasticHorizonYears,
  currency,
  onChangeMlBlendWeight,
  onChangeHorizon,
  onRecompute,
  onNavigate,
  onSaveExperiment,
}) => {
  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Control Header */}
      <div className="rounded-xl border border-[#C5A66A]/35 bg-[#101C2C] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-[11px] font-mono text-[#C5A66A]">ARTIFACT 05 — QUANTIX DECISION INTELLIGENCE (FLAGSHIP)</div>
          <h2 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
            Integrated Quantitative Investment Decision Workflow
          </h2>
          <p className="text-xs text-[#D8DEE5]/75">
            Data Layer → Machine Learning Views → Portfolio Theory → KKT Optimization → Stochastic SDE Simulation → Tail Risk → Report
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
          <label className="space-y-1 min-w-[160px] w-full sm:w-auto">
            <span className="flex justify-between text-[#D8DEE5]/75">
              <span>ML View Blend Weight (τ)</span>
              <span className="font-mono text-[#C5A66A]">{(mlBlendWeight * 100).toFixed(0)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={mlBlendWeight}
              onChange={(e) => onChangeMlBlendWeight(Number(e.target.value))}
              className="w-full accent-[#C5A66A]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[#D8DEE5]/75 block">Simulation Horizon</span>
            <select
              value={stochasticHorizonYears}
              onChange={(e) => onChangeHorizon(Number(e.target.value))}
              className="rounded border border-[#263C52] bg-[#0B1523] px-2.5 py-1.5 font-mono text-[#F3F0E9]"
            >
              {[0.5, 1, 2, 3, 5].map((y) => (
                <option key={y} value={y}>
                  {y} Year{y > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </label>

          {onSaveExperiment && (
            <button
              type="button"
              onClick={onSaveExperiment}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3 py-2 text-xs font-medium text-[#C5A66A] hover:bg-[#1E324B] whitespace-nowrap"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Run</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRecompute}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C5A66A] px-4 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Recompute Pipeline</span>
          </button>
        </div>
      </div>

      {/* Step-by-Step Pipeline Architecture Trace */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 space-y-1.5">
          <div className="font-semibold text-teal-300">01–02. Data & ML Views</div>
          <div className="text-slate-300">
            {integrated.selectedSymbols.length} PSX securities blended at τ ={' '}
            {(integrated.mlBlendWeight * 100).toFixed(0)}%.
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            Mean Blended E(R):{' '}
            {(
              (integrated.blendedExpectedReturns.reduce((a, b) => a + b, 0) /
                integrated.blendedExpectedReturns.length) *
              100
            ).toFixed(2)}
            %
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 space-y-1.5">
          <div className="font-semibold text-teal-300">03. Portfolio Covariance</div>
          <div className="text-slate-300">
            Diversification Ratio {integrated.portfolio.diversificationRatio.toFixed(2)}x · Beta{' '}
            {integrated.portfolio.portfolioBeta.toFixed(2)}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            Portfolio σp: {(integrated.portfolio.volatility * 100).toFixed(2)}%
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 space-y-1.5">
          <div className="font-semibold text-teal-300">04. KKT Optimization</div>
          <div className="text-slate-300">
            {integrated.optimization.kkt.solverMethod}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            Sharpe: {integrated.portfolio.sharpeRatio.toFixed(3)} · Primal Err{' '}
            {integrated.optimization.kkt.primalFeasibilityError.toExponential(1)}
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 space-y-1.5">
          <div className="font-semibold text-teal-300">05–06. Stochastic & Tail Risk</div>
          <div className="text-slate-300">
            Median {stochasticHorizonYears}Y Wealth: {currency}{' '}
            {integrated.stochastic.summaryStats.medianTerminal.toLocaleString(undefined, {
              maximumFractionDigits: 0,
            })}
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            95% VaR: {(integrated.var95.historicalVarPct * 100).toFixed(2)}% · CVaR:{' '}
            {(integrated.var95.historicalCvarPct * 100).toFixed(2)}%
          </div>
        </div>
      </div>

      {/* ML Forecasts vs Historical Return Table + Strategy Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            ML Return Views Integrated into Portfolio Optimization
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-slate-800 text-slate-400 font-sans">
                <tr>
                  <th className="py-2 pr-3">Symbol</th>
                  <th className="py-2 px-2">ML Model</th>
                  <th className="py-2 px-2 text-right">Hist E(R)</th>
                  <th className="py-2 px-2 text-right">ML View</th>
                  <th className="py-2 px-2 text-right">Blended E(R)</th>
                  <th className="py-2 pl-2 text-right">Optimal W*</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {integrated.selectedSymbols.map((sym, i) => {
                  const mlInfo = integrated.mlBestModelsByAsset[sym];
                  return (
                    <tr key={sym}>
                      <td className="py-2 pr-3 font-semibold text-slate-200">{sym}</td>
                      <td className="py-2 px-2 font-sans text-slate-400">{mlInfo?.modelName}</td>
                      <td className="py-2 px-2 text-right text-slate-300">
                        {(integrated.historicalExpectedReturns[i] * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 px-2 text-right text-sky-300">
                        {(integrated.mlExpectedReturns[i] * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 px-2 text-right text-emerald-400">
                        {(integrated.blendedExpectedReturns[i] * 100).toFixed(2)}%
                      </td>
                      <td className="py-2 pl-2 text-right font-semibold text-teal-300">
                        {(integrated.optimization.weights[i] * 100).toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Alternative Portfolio Strategy Comparison
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-slate-800 text-slate-400 font-sans">
                <tr>
                  <th className="py-2 pr-3">Strategy</th>
                  <th className="py-2 px-2 text-right">E(Rp)</th>
                  <th className="py-2 px-2 text-right">Vol (σ)</th>
                  <th className="py-2 px-2 text-right">Sharpe</th>
                  <th className="py-2 px-2 text-right">95% VaR ({currency})</th>
                  <th className="py-2 pl-2 text-right">Max DD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {integrated.strategyComparison.map((st, idx) => (
                  <tr key={st.name} className={idx === 0 ? 'bg-teal-950/20' : ''}>
                    <td className="py-2.5 pr-3 font-sans font-medium text-slate-100">{st.name}</td>
                    <td className="py-2.5 px-2 text-right text-emerald-400">
                      {(st.expectedReturn * 100).toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-200">
                      {(st.volatility * 100).toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-2 text-right text-teal-300 font-semibold">
                      {st.sharpeRatio.toFixed(3)}
                    </td>
                    <td className="py-2.5 px-2 text-right text-amber-300">
                      {st.var95Amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </td>
                    <td className="py-2.5 pl-2 text-right text-rose-400">
                      {(st.maxDrawdown * 100).toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pt-2">
            <HorizontalBarChart
              items={integrated.selectedSymbols.map((s, i) => ({
                label: s,
                value: integrated.optimization.weights[i],
              }))}
              primaryLabel="Consolidated Optimal Allocation"
            />
          </div>
        </div>
      </div>

      {/* Stochastic Wealth Fan + Mathematical Justification & Limitations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Simulated Optimal Portfolio Capital Envelope ({stochasticHorizonYears}Y GBM)
          </h3>
          <StochasticPathsChart
            timeGrid={integrated.stochastic.timeGrid}
            samplePaths={integrated.stochastic.samplePaths}
            percentileBands={integrated.stochastic.percentileBands}
            currency={currency}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Consolidated Mathematical Justification & Limitations
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 whitespace-nowrap"
            >
              Export PDF Report
            </button>
          </div>
          <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
            {integrated.narrativeJustification.map((line, i) => (
              <div key={i} className="border-t border-slate-800/70 pt-2">
                {line}
              </div>
            ))}
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-800 text-[11px] text-amber-200/90 leading-relaxed">
            <div className="font-semibold text-amber-300">Model Confidence & Limitations</div>
            {integrated.modelConfidenceAndLimitations.map((lim, i) => (
              <div key={i}>• {lim}</div>
            ))}
          </div>
        </div>
      </div>

      <ExplainabilityPanel
        spec={{
          artifactCode: 'ARTIFACT 05 · QUANTIX DECISION INTELLIGENCE',
          title: 'End-to-End Quantitative Synthesis',
          formula: 'μ_blend = (1−τ)μ_hist + τ·μ_ML   ⇒   max Sharpe(w | μ_blend, Σ)   ⇒   S_T = S₀ exp((μ_p − ½σ_p²)T + σ_p W_T)',
          variables: `Active securities (${integrated.selectedSymbols.join(', ')}), ML view weight τ = ${(mlBlendWeight * 100).toFixed(0)}%, capital = ${currency} ${integrated.optimization.config.capital.toLocaleString()}, horizon T = ${stochasticHorizonYears}Y.`,
          assumptions:
            'Combines out-of-sample ML views with empirical shrinkage priors, enforces KKT box/sector constraints, and models terminal wealth uncertainty under seeded Brownian diffusion.',
          methodology:
            'Executes ML OOS screening per asset, blends expected returns, runs KKT constrained optimization, simulates 1,000 forward wealth paths, and compares against Equal-Weight 1/N and GMVP benchmarks.',
          selectionRationale:
            integrated.narrativeJustification[0] ?? 'Consolidated maximum Sharpe allocation dominates passive equal-weight allocation.',
          financialMeaning: `Consolidated strategy yields ${(integrated.portfolio.expectedReturn * 100).toFixed(2)}% expected return, ${integrated.portfolio.sharpeRatio.toFixed(3)} Sharpe, and ${(integrated.var95.historicalVarPct * 100).toFixed(2)}% daily 95% VaR.`,
          limitations:
            integrated.modelConfidenceAndLimitations[0] ?? 'All outputs reflect quantitative decision support conditional on historical covariance and data provenance.',
        }}
      />
    </div>
  );
};
