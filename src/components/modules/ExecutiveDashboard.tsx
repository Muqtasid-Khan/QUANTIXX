import React from 'react';
import { ArrowRight } from 'lucide-react';
import type {
  IntegratedDecisionResult,
  MarketDataset,
  MlRunResult,
  NavSectionId,
  OptimizationResult,
  PortfolioMetrics,
  StochasticResult,
  VarBreakdown,
} from '../../types/quant';
import { HorizontalBarChart, TimeSeriesChart } from '../charts/QuantCharts';

interface ExecutiveDashboardProps {
  dataset: MarketDataset;
  portfolio: PortfolioMetrics;
  optimization: OptimizationResult;
  var95: VarBreakdown;
  stochastic: StochasticResult;
  mlRun: MlRunResult;
  integrated: IntegratedDecisionResult;
  onNavigate: (id: NavSectionId) => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  dataset,
  portfolio,
  optimization,
  var95,
  stochastic,
  mlRun,
  integrated,
  onNavigate,
}) => {
  const bestMl = mlRun.models.find((m) => m.modelId === mlRun.bestModelId) ?? mlRun.models[0];
  const sectors = Array.from(new Set(portfolio.assetStats.map((a) => a.sector)));

  // Portfolio cumulative equity curve vs equal-weighted benchmark
  const eqPrices = portfolio.drawdownSeries.map((d) => d.equity);
  const dates = portfolio.drawdownSeries.map((d) => d.date);
  const benchBars = dataset.benchmark.bars.slice(-dates.length);
  const benchBase = benchBars[0]?.close || 1;
  const benchNormalized = benchBars.map((b) => (b.close / benchBase) * 100);

  const allocationItems = portfolio.symbols.map((sym, i) => ({
    label: sym,
    value: optimization.weights[i],
    secondaryValue: optimization.equalWeights[i],
  }));

  const kpis = [
    {
      label: 'Portfolio Expected Return',
      value: `${(portfolio.expectedReturn * 100).toFixed(2)}%`,
      sub: `Annualized (252d) · Rf ${(optimization.config.riskFreeRate * 100).toFixed(1)}%`,
      accent: portfolio.expectedReturn >= 0 ? 'text-emerald-400' : 'text-rose-400',
    },
    {
      label: 'Portfolio Volatility',
      value: `${(portfolio.volatility * 100).toFixed(2)}%`,
      sub: `Diversification Ratio ${portfolio.diversificationRatio.toFixed(2)}x`,
      accent: 'text-slate-100',
    },
    {
      label: 'Sharpe Ratio',
      value: portfolio.sharpeRatio.toFixed(3),
      sub: `Equal-Weight 1/N: ${optimization.equalWeightMetrics.sharpeRatio.toFixed(3)}`,
      accent: portfolio.sharpeRatio > optimization.equalWeightMetrics.sharpeRatio ? 'text-teal-400' : 'text-slate-100',
    },
    {
      label: 'Daily Value at Risk (95%)',
      value: `${(var95.historicalVarPct * 100).toFixed(2)}%`,
      sub: `${dataset.currency} ${var95.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })} · CVaR ${(var95.historicalCvarPct * 100).toFixed(2)}%`,
      accent: 'text-amber-400',
    },
    {
      label: 'Maximum Drawdown',
      value: `${(portfolio.maxDrawdown * 100).toFixed(2)}%`,
      sub: `Calmar ${portfolio.calmarRatio.toFixed(2)} · Beta ${portfolio.portfolioBeta.toFixed(2)}`,
      accent: 'text-rose-400',
    },
    {
      label: 'Optimization Objective',
      value: optimization.config.objective.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      sub: `KKT Residual ${optimization.kkt.stationarityResidual.toExponential(1)}`,
      accent: 'text-teal-300',
    },
    {
      label: 'Best Validated ML Model',
      value: bestMl.modelName.split('(')[0].trim(),
      sub:
        bestMl.r2Oos !== undefined
          ? `OOS R² ${bestMl.r2Oos.toFixed(3)} · ${mlRun.beatsBaseline ? 'Beats Baseline' : 'Matches Baseline'}`
          : `ROC-AUC ${(bestMl.rocAuc ?? 0).toFixed(3)}`,
      accent: mlRun.beatsBaseline ? 'text-emerald-400' : 'text-amber-300',
    },
    {
      label: `Monte Carlo Median (${stochastic.config.horizonYears}Y)`,
      value: `${dataset.currency} ${stochastic.summaryStats.medianTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      sub: `${stochastic.config.numPaths} paths · P(Gain) ${(stochastic.summaryStats.probProfit * 100).toFixed(1)}%`,
      accent: 'text-slate-100',
    },
  ];

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Editorial Executive Banner with Research Suite Photography */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800/90 bg-[#0B1220]">
        <img
          src="/src/assets/images/trading_research_suite_1796485691736.jpg"
          alt="Institutional quantitative research environment"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#06090F]/95 via-[#06090F]/85 to-[#0A221C]/75" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="space-y-1.5">
            <div className="text-[11px] font-mono text-[#D4AF37]">
              <span>{dataset.exchange}</span>
              <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
              <span>{sectors.length} Active Sectors</span>
              <span aria-hidden="true" className="mx-2 text-slate-500">·</span>
              <span>{portfolio.symbols.length} of {dataset.securities.length} Securities Selected</span>
            </div>
            <h2 className="font-editorial text-2xl font-semibold text-[#F5F3EE]">
              Portfolio Intelligence & Risk Overview
            </h2>
            <div className="text-xs text-slate-300">{dataset.sourceLabel}</div>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('market')}
              className="rounded-lg border border-[#D4AF37]/40 bg-[#06090F]/80 px-3.5 py-2 text-xs font-medium text-[#D4AF37] hover:border-[#D4AF37] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <span>Configure Universe / Upload CSV</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 8-Cell Institutional KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 flex flex-col justify-between gap-2"
          >
            <div className="text-xs font-medium text-slate-400">{kpi.label}</div>
            <div className={`font-mono text-xl font-semibold tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-400 truncate">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Primary Visual Anchor: Equity Curve vs Benchmark + Optimal Allocation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="min-w-0 xl:col-span-2 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Portfolio Backtest Trajectory vs {dataset.benchmark.symbol}
              </h2>
              <p className="text-xs text-slate-400">
                Indexed to Base 100 over {dates.length} trading sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('portfolio')}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 whitespace-nowrap"
            >
              Open Portfolio Theory
            </button>
          </div>
          <TimeSeriesChart
            labels={dates}
            series={[
              { name: 'Active Portfolio', color: '#14B8A6', values: eqPrices },
              { name: dataset.benchmark.symbol, color: '#64748B', values: benchNormalized, dashed: true },
            ]}
            height={250}
            valueFormatter={(v) => v.toFixed(1)}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Optimal vs Equal Weight (1/N)
              </h2>
              <p className="text-xs text-slate-400">
                Capital {dataset.currency} {optimization.config.capital.toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('optimization')}
              className="text-xs font-medium text-teal-400 hover:text-teal-300 whitespace-nowrap"
            >
              Tune Solver
            </button>
          </div>
          <HorizontalBarChart
            items={allocationItems}
            primaryLabel="Optimized"
            secondaryLabel="Equal (1/N)"
          />
        </div>
      </div>

      {/* Executive Analytical Summary */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Executive Decision-Support Summary
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('integrated')}
            className="text-xs font-medium text-teal-400 hover:text-teal-300 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Inspect 7-Step Integrated Engine</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-300 leading-relaxed">
          {integrated.narrativeJustification.map((p, idx) => (
            <div key={idx} className="min-w-0 border-t border-slate-800/80 pt-3">
              {p}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
