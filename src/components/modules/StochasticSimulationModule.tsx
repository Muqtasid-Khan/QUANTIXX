import React, { lazy } from 'react';
import { BookmarkPlus } from 'lucide-react';
import type { MarketDataset, StochasticConfig, StochasticModelType, StochasticResult } from '../../types/quant';
import { HistogramChart, StochasticPathsChart, TimeSeriesChart } from '../charts/QuantCharts';
import { ExplainabilityPanel } from '../common/ExplainabilityPanel';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const StochasticPaths3D = lazy(() =>
  import('../three/StochasticPaths3D').then((m) => ({ default: m.StochasticPaths3D }))
);

interface StochasticSimulationModuleProps {
  config: StochasticConfig;
  result: StochasticResult;
  dataset: MarketDataset;
  onChangeConfig: (next: StochasticConfig) => void;
  onCalibrateFromSecurity: (symbol: string) => void;
  onSaveExperiment?: () => void;
}

const MODELS: { id: StochasticModelType; label: string; equation: string }[] = [
  {
    id: 'gbm',
    label: 'Geometric Brownian Motion (Exact Itô)',
    equation: 'dS(t) = μS(t)dt + σS(t)dW(t)  ⇒  S(t+Δt) = S(t)exp[(μ - σ²/2)Δt + σ√Δt Z]',
  },
  {
    id: 'euler_maruyama_gbm',
    label: 'Euler-Maruyama GBM Discretization',
    equation: 'S(t+Δt) = S(t)[1 + μΔt + σ√Δt Z]  (O(Δt) strong convergence scheme)',
  },
  {
    id: 'abm',
    label: 'Arithmetic Brownian Motion (ABM)',
    equation: 'dS(t) = μS₀dt + σS₀dW(t)  (Gaussian additive increments)',
  },
  {
    id: 'heston',
    label: 'Heston Stochastic Volatility',
    equation: 'dS(t) = μS(t)dt + √v(t)S(t)dW₁,  dv(t) = κ(θ - v(t))dt + ξ√v(t)dW₂',
  },
];

export const StochasticSimulationModule: React.FC<StochasticSimulationModuleProps> = ({
  config,
  result,
  dataset,
  onChangeConfig,
  onCalibrateFromSecurity,
  onSaveExperiment,
}) => {
  const update = (patch: Partial<StochasticConfig>) => onChangeConfig({ ...config, ...patch });
  const activeModelMeta = MODELS.find((m) => m.id === config.model) ?? MODELS[0];

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Controls & Calibration */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono text-[#C5A66A]">ARTIFACT 03 — QUANTIX STOCHASTIC LAB</div>
            <h2 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
              Stochastic Differential Equations & Monte Carlo Engine
            </h2>
            <p className="text-xs text-[#D8DEE5]/75">
              Deterministic seeded Mulberry32 + Box-Muller simulation of Wiener, GBM, Euler-Maruyama, and Heston processes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {onSaveExperiment && (
              <button
                type="button"
                onClick={onSaveExperiment}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3 py-1.5 text-xs font-medium text-[#C5A66A] hover:bg-[#1E324B]"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save Experiment</span>
              </button>
            )}
            <span className="text-[#D8DEE5]/75">Calibrate μ, σ from Ticker:</span>
            <select
              onChange={(e) => {
                if (e.target.value) onCalibrateFromSecurity(e.target.value);
              }}
              defaultValue=""
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-200 font-mono"
            >
              <option value="" disabled>
                Select Security...
              </option>
              {dataset.securities.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => update({ model: m.id })}
              className={`p-2.5 rounded-lg border text-left transition-colors ${
                config.model === m.id
                  ? 'border-teal-500/50 bg-teal-500/12 text-teal-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">{m.label}</div>
            </button>
          ))}
        </div>

        <div className="rounded-md bg-[#090D16] border border-slate-800 px-3.5 py-2.5 font-mono text-xs text-teal-300 overflow-x-auto">
          {activeModelMeta.equation}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400 block">Initial S₀ ({dataset.currency})</span>
            <input
              type="number"
              min={1}
              value={config.s0}
              onChange={(e) => update({ s0: Math.max(1, Number(e.target.value) || 100) })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Drift μ ({(config.mu * 100).toFixed(1)}%)</span>
            <input
              type="range"
              min={-0.15}
              max={0.5}
              step={0.01}
              value={config.mu}
              onChange={(e) => update({ mu: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Vol σ ({(config.sigma * 100).toFixed(1)}%)</span>
            <input
              type="range"
              min={0.05}
              max={0.8}
              step={0.01}
              value={config.sigma}
              onChange={(e) => update({ sigma: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Horizon T ({config.horizonYears}Y)</span>
            <input
              type="range"
              min={0.25}
              max={5}
              step={0.25}
              value={config.horizonYears}
              onChange={(e) => update({ horizonYears: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Paths N</span>
            <select
              value={config.numPaths}
              onChange={(e) => update({ numPaths: Number(e.target.value) })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-slate-100"
            >
              {[250, 500, 1000, 2000].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Steps / Year</span>
            <select
              value={config.stepsPerYear}
              onChange={(e) => update({ stepsPerYear: Number(e.target.value) })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-slate-100"
            >
              {[52, 126, 252].map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Random Seed</span>
            <input
              type="number"
              value={config.seed}
              onChange={(e) => update({ seed: Number(e.target.value) || 1 })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100"
            />
          </label>
        </div>

        {config.model === 'heston' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 block">Mean Reversion κ ({config.kappa.toFixed(1)})</span>
              <input
                type="range"
                min={0.5}
                max={6}
                step={0.25}
                value={config.kappa}
                onChange={(e) => update({ kappa: Number(e.target.value) })}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Long-Run Var θ ({config.theta.toFixed(3)})</span>
              <input
                type="range"
                min={0.01}
                max={0.25}
                step={0.01}
                value={config.theta}
                onChange={(e) => update({ theta: Number(e.target.value) })}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Vol-of-Vol ξ ({config.xi.toFixed(2)})</span>
              <input
                type="range"
                min={0.05}
                max={0.8}
                step={0.05}
                value={config.xi}
                onChange={(e) => update({ xi: Number(e.target.value) })}
                className="w-full accent-teal-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Leverage Corr ρ ({config.rho.toFixed(2)})</span>
              <input
                type="range"
                min={-0.9}
                max={0.5}
                step={0.05}
                value={config.rho}
                onChange={(e) => update({ rho: Number(e.target.value) })}
                className="w-full accent-teal-500"
              />
            </label>
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          {
            label: 'MC Mean Terminal',
            value: result.summaryStats.meanTerminal.toFixed(2),
            sub: `Exact E[S_T]: ${result.summaryStats.theoreticalMeanTerminal.toFixed(2)}`,
          },
          {
            label: 'Median Terminal (P50)',
            value: result.summaryStats.medianTerminal.toFixed(2),
            sub: `Exp. Growth: ${((result.summaryStats.medianTerminal / config.s0 - 1) * 100).toFixed(1)}%`,
          },
          {
            label: 'Probability of Profit',
            value: `${(result.summaryStats.probProfit * 100).toFixed(1)}%`,
            sub: `P(S_T > ${config.s0.toFixed(0)})`,
          },
          {
            label: 'Itô Convexity Drag',
            value: `-${(result.summaryStats.itoConvexityDragAnnual * 100).toFixed(2)}%/yr`,
            sub: '-0.5 σ² term in d(ln S)',
          },
          {
            label: 'Terminal 95% VaR Loss',
            value: `${(result.summaryStats.var95TerminalLossPct * 100).toFixed(2)}%`,
            sub: `CVaR: ${(result.summaryStats.cvar95TerminalLossPct * 100).toFixed(2)}%`,
          },
          {
            label: 'Terminal Dispersion σ_T',
            value: result.summaryStats.stdTerminal.toFixed(2),
            sub: `Analytical: ${result.summaryStats.theoreticalStdTerminal.toFixed(2)}`,
          },
        ].map((card) => (
          <div key={card.label} className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 space-y-1">
            <div className="text-[11px] text-slate-400">{card.label}</div>
            <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">{card.value}</div>
            <div className="text-[11px] font-mono text-slate-500 truncate">{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Charts: Simulated Paths + Terminal Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Simulated Asset-Price Trajectories & Percentile Fan Bands
          </h3>
          <StochasticPathsChart
            timeGrid={result.timeGrid}
            samplePaths={result.samplePaths}
            percentileBands={result.percentileBands}
            currency={dataset.currency}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Terminal Price Distribution vs Theoretical Log-Normal PDF
          </h3>
          <p className="text-xs text-slate-400">
            Empirical histogram (teal bars) overlaid with analytical Log-Normal density (amber curve)
          </p>
          <HistogramChart
            bins={result.terminalHistogram.map((b) => ({
              binStart: b.binStart,
              binEnd: b.binEnd,
              value: b.empiricalDensity,
              overlayValue: b.theoreticalDensity,
            }))}
            xFormatter={(v) => v.toFixed(0)}
          />
        </div>
      </div>

      {/* Wiener Process + Monte Carlo Convergence + Option Pricing */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Standard Wiener Process W(t) Paths
          </h3>
          <p className="text-xs text-slate-400">W(0)=0, independent increments ~ N(0, Δt)</p>
          <TimeSeriesChart
            labels={result.timeGrid.filter((_, i) => i % Math.max(1, Math.floor(result.timeGrid.length / 60)) === 0).map((t) => `${t.toFixed(2)}y`)}
            series={result.wienerPaths.slice(0, 4).map((wp, idx) => ({
              name: `W_${idx + 1}(t)`,
              color: ['#14B8A6', '#38BDF8', '#F59E0B', '#94A3B8'][idx],
              values: wp.filter((_, i) => i % Math.max(1, Math.floor(result.timeGrid.length / 60)) === 0),
            }))}
            zeroLine
            height={200}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Monte Carlo Estimator Convergence
          </h3>
          <p className="text-xs text-slate-400">Sample mean E[S_T] converging to analytical expectation</p>
          <TimeSeriesChart
            labels={result.convergenceCurve.map((c) => `N=${c.nPaths}`)}
            series={[
              {
                name: 'MC Sample Mean',
                color: '#14B8A6',
                values: result.convergenceCurve.map((c) => c.sampleMean),
              },
              {
                name: 'Theoretical E[S_T]',
                color: '#F59E0B',
                values: result.convergenceCurve.map((c) => c.theoreticalMean),
                dashed: true,
              },
            ]}
            height={200}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              European Option Pricing (BS vs MC)
            </h3>
            <label className="text-xs flex items-center gap-1.5 text-slate-400">
              <span>Strike K:</span>
              <input
                type="number"
                value={config.strike}
                onChange={(e) => update({ strike: Math.max(1, Number(e.target.value) || config.s0) })}
                className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
              />
            </label>
          </div>
          <div className="space-y-2 text-xs font-mono tabular-nums">
            <div className="flex justify-between border-b border-slate-800/70 pb-1.5">
              <span className="font-sans text-slate-400">Black-Scholes Call / Put</span>
              <span className="text-teal-300">
                {result.optionPricing.bsCall.toFixed(2)} / {result.optionPricing.bsPut.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-1.5">
              <span className="font-sans text-slate-400">Risk-Neutral MC Call / Put</span>
              <span className="text-slate-100">
                {result.optionPricing.mcCall.toFixed(2)} / {result.optionPricing.mcPut.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-1.5">
              <span className="font-sans text-slate-400">MC Standard Error (Call)</span>
              <span className="text-slate-300">±{result.optionPricing.mcCallStdErr.toFixed(3)}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-1.5">
              <span className="font-sans text-slate-400">Delta (Call / Put)</span>
              <span className="text-slate-200">
                {result.optionPricing.greeks.deltaCall.toFixed(3)} /{' '}
                {result.optionPricing.greeks.deltaPut.toFixed(3)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-800/70 pb-1.5">
              <span className="font-sans text-slate-400">Gamma / Vega (1%)</span>
              <span className="text-slate-200">
                {result.optionPricing.greeks.gamma.toFixed(4)} /{' '}
                {result.optionPricing.greeks.vega.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-slate-400">Theta (Daily) / Rho (1%)</span>
              <span className="text-slate-200">
                {result.optionPricing.greeks.thetaCall.toFixed(3)} /{' '}
                {result.optionPricing.greeks.rhoCall.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3D Stochastic Trajectories & Monte Carlo Probability Cloud */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              3D Stochastic Sample Paths & Terminal Probability Cloud
            </h3>
            <p className="text-xs text-[#D8DEE5]/75">
              Quantile-ranked sample trajectories across time alongside the terminal Monte Carlo distribution cloud
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#C5A66A]">Seed #{config.seed} · {config.numPaths} Paths</span>
        </div>
        <LazyThreeSlot
          heightClass="h-[260px] sm:h-[320px] lg:h-[340px]"
          label="Loading 3D stochastic trajectories…"
        >
          <StochasticPaths3D result={result} />
        </LazyThreeSlot>
      </div>

      <ExplainabilityPanel
        spec={{
          artifactCode: 'ARTIFACT 03 · QUANTIX STOCHASTIC LAB',
          title: activeModelMeta.label,
          formula: activeModelMeta.equation,
          variables: `Initial value S₀ = ${config.s0}, drift μ = ${(config.mu * 100).toFixed(1)}%, volatility σ = ${(config.sigma * 100).toFixed(1)}%, horizon T = ${config.horizonYears}Y, strike K = ${config.strike}, seed = ${config.seed}.`,
          assumptions:
            config.model === 'heston'
              ? 'Variance follows a mean-reverting CIR square-root diffusion with leverage correlation ρ; prices remain strictly positive.'
              : 'Standard Brownian increments dW(t) ~ N(0, dt) are independent and stationary; Itô Lemma adds the -0.5σ² convexity correction to log-returns.',
          methodology: `Simulates ${config.numPaths} deterministic paths over ${Math.round(config.horizonYears * config.stepsPerYear)} time steps and prices European options via both closed-form Black-Scholes and discounted risk-neutral Monte Carlo.`,
          selectionRationale:
            `Reproducible PRNG seed (${config.seed}) produces theoretical E[S_T] = ${result.summaryStats.theoreticalMeanTerminal.toFixed(0)} vs empirical MC mean ${result.summaryStats.meanTerminal.toFixed(0)} (option parity diff ${result.optionPricing.callDiffAbs.toFixed(2)}).`,
          financialMeaning: `Probability of positive terminal gain is ${(result.summaryStats.probProfit * 100).toFixed(1)}%, with Itô variance drag of ${(result.summaryStats.itoConvexityDragAnnual * 100).toFixed(2)}%/yr separating arithmetic drift from geometric compounding.`,
          limitations:
            'Standard GBM omits sudden earnings jumps or extreme regime discontinuities unless Heston stochastic volatility or jump processes are selected.',
        }}
      />
    </div>
  );
};
