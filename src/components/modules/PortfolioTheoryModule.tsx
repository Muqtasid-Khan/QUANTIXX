import React, { lazy, useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import type { PortfolioMetrics } from '../../types/quant';
import { CorrelationHeatmap, EfficientFrontierChart } from '../charts/QuantCharts';
import { ExplainabilityPanel } from '../common/ExplainabilityPanel';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const PortfolioCorrelationNetwork3D = lazy(() =>
  import('../three/PortfolioCorrelationNetwork3D').then((m) => ({
    default: m.PortfolioCorrelationNetwork3D,
  }))
);
const PortfolioSurface3D = lazy(() =>
  import('../three/PortfolioSurface3D').then((m) => ({ default: m.PortfolioSurface3D }))
);

interface PortfolioTheoryModuleProps {
  portfolio: PortfolioMetrics;
  weights: number[];
  riskFreeRate: number;
  riskAversion: number;
  twoAssetPair: [number, number];
  onChangeWeights: (weights: number[]) => void;
  onChangeRiskAversion: (a: number) => void;
  onChangeTwoAssetPair: (pair: [number, number]) => void;
  onApplyPreset: (preset: 'equal' | 'gmvp' | 'tangency') => void;
  onSavePortfolio?: () => void;
}

export const PortfolioTheoryModule: React.FC<PortfolioTheoryModuleProps> = ({
  portfolio,
  weights,
  riskFreeRate,
  riskAversion,
  twoAssetPair,
  onChangeWeights,
  onChangeRiskAversion,
  onChangeTwoAssetPair,
  onApplyPreset,
  onSavePortfolio,
}) => {
  const [view3D, setView3D] = useState<'manifold' | 'network'>('manifold');

  const handleSliderChange = (idx: number, newVal: number) => {
    const next = weights.slice();
    next[idx] = newVal;
    const sum = next.reduce((a, b) => a + b, 0);
    if (sum > 1e-6) {
      onChangeWeights(next.map((v) => v / sum));
    }
  };

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Top Interactive Weighting + Metrics Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="min-w-0 rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-4">
          <div className="text-[11px] font-mono text-[#C5A66A]">ARTIFACT 02 — QUANTIX PORTFOLIO INTELLIGENCE</div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              Interactive Portfolio Weights
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {onSavePortfolio && (
                <button
                  type="button"
                  onClick={onSavePortfolio}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#C5A66A]/45 bg-[#16263A] text-[#C5A66A] hover:bg-[#1E324B]"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  <span>Save</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onApplyPreset('equal')}
                className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:text-white"
              >
                1/N
              </button>
              <button
                type="button"
                onClick={() => onApplyPreset('gmvp')}
                className="px-2 py-1 rounded bg-slate-800 text-slate-300 hover:text-white"
              >
                GMVP
              </button>
              <button
                type="button"
                onClick={() => onApplyPreset('tangency')}
                className="px-2 py-1 rounded bg-teal-600/25 text-teal-300 border border-teal-500/30 hover:bg-teal-600/35"
              >
                Tangency
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {portfolio.symbols.map((sym, idx) => (
              <div key={sym} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-mono font-medium text-slate-200">{sym}</span>
                  <span className="font-mono tabular-nums text-teal-300">
                    {(portfolio.weights[idx] * 100).toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.01}
                  value={Math.max(0, Math.min(0.6, portfolio.weights[idx]))}
                  onChange={(e) => handleSliderChange(idx, Number(e.target.value))}
                  className="w-full accent-teal-500"
                />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
            <label className="space-y-1 block">
              <span className="flex justify-between text-slate-400">
                <span>Investor Risk Aversion (A)</span>
                <span className="font-mono text-slate-200">{riskAversion.toFixed(1)}</span>
              </span>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={riskAversion}
                onChange={(e) => onChangeRiskAversion(Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 pt-2 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-400">Expected Return</div>
                <div className="text-sm font-semibold text-emerald-400">
                  {(portfolio.expectedReturn * 100).toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Volatility (σp)</div>
                <div className="text-sm font-semibold text-slate-100">
                  {(portfolio.volatility * 100).toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Sharpe Ratio</div>
                <div className="text-sm font-semibold text-teal-400">
                  {portfolio.sharpeRatio.toFixed(3)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Utility U</div>
                <div className="text-sm font-semibold text-sky-300">
                  {(portfolio.utility * 100).toFixed(2)}%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Efficient Frontier, CML, Tangency, Indifference Curve */}
        <div className="min-w-0 xl:col-span-2 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Markowitz Efficient Frontier, CML & Indifference Curve
              </h2>
              <p className="text-xs text-slate-400">
                Diversification Ratio: {portfolio.diversificationRatio.toFixed(2)}x · Portfolio Beta:{' '}
                {portfolio.portfolioBeta.toFixed(2)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Two-Asset Curve:</span>
              <select
                value={twoAssetPair[0]}
                onChange={(e) => onChangeTwoAssetPair([Number(e.target.value), twoAssetPair[1]])}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 font-mono"
              >
                {portfolio.symbols.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
              <span className="text-slate-500">vs</span>
              <select
                value={twoAssetPair[1]}
                onChange={(e) => onChangeTwoAssetPair([twoAssetPair[0], Number(e.target.value)])}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-200 font-mono"
              >
                {portfolio.symbols.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <EfficientFrontierChart
            frontier={portfolio.efficientFrontier}
            gmvp={portfolio.gmvp}
            tangency={portfolio.tangency}
            currentPortfolio={{
              expectedReturn: portfolio.expectedReturn,
              volatility: portfolio.volatility,
              sharpeRatio: portfolio.sharpeRatio,
            }}
            riskFreeRate={riskFreeRate}
            riskAversion={riskAversion}
            assets={portfolio.assetStats}
            feasibleCloud={portfolio.feasibleCloud}
            twoAssetCurve={portfolio.twoAssetCurve}
          />
        </div>
      </div>

      {/* 3D Interactive Risk-Return-Beta Manifold */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0B1220] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              {view3D === 'manifold'
                ? 'Three-Dimensional Risk–Return–Beta Manifold'
                : 'Three-Dimensional Asset Correlation & Exposure Network'}
            </h3>
            <p className="text-xs text-[#D8DEE5]/75">
              {view3D === 'manifold'
                ? 'Spatial Sharpe surface, 3D Efficient Frontier spline, individual equities, and active/tangency beacons'
                : 'Interactive 3D correlation topology linking co-moving PSX securities with allocation-sized asset spheres'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] p-1 text-xs">
            <button
              type="button"
              onClick={() => setView3D('manifold')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                view3D === 'manifold' ? 'bg-[#C5A66A] text-[#101C2C]' : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              3D Manifold
            </button>
            <button
              type="button"
              onClick={() => setView3D('network')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                view3D === 'network' ? 'bg-[#C5A66A] text-[#101C2C]' : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              Correlation Network
            </button>
          </div>
        </div>
        <LazyThreeSlot
          heightClass="h-[270px] sm:h-[340px] lg:h-[360px]"
          label="Loading 3D portfolio visualization…"
        >
          {view3D === 'manifold' ? (
            <PortfolioSurface3D portfolio={portfolio} riskFreeRate={riskFreeRate} />
          ) : (
            <PortfolioCorrelationNetwork3D portfolio={portfolio} />
          )}
        </LazyThreeSlot>
      </div>

      {/* CAPM Table + Covariance/Correlation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              CAPM Beta, Market Risk Premium & Alpha Analysis
            </h3>
            <p className="text-xs text-slate-400">
              E(Ri) = Rf + βi(E(Rm) − Rf) computed against market benchmark
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-slate-800 text-slate-400 font-sans">
                <tr>
                  <th className="py-2 pr-3">Symbol</th>
                  <th className="py-2 px-2 text-right">Realized E(R)</th>
                  <th className="py-2 px-2 text-right">Vol (σ)</th>
                  <th className="py-2 px-2 text-right">Beta (β)</th>
                  <th className="py-2 px-2 text-right">CAPM E(R)</th>
                  <th className="py-2 px-2 text-right">Jensen α</th>
                  <th className="py-2 pl-2 text-right">Sharpe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {portfolio.assetStats.map((a) => (
                  <tr key={a.symbol}>
                    <td className="py-2 pr-3 font-semibold text-slate-200">{a.symbol}</td>
                    <td className="py-2 px-2 text-right text-slate-200">
                      {(a.annualReturn * 100).toFixed(2)}%
                    </td>
                    <td className="py-2 px-2 text-right text-slate-300">
                      {(a.annualVolatility * 100).toFixed(2)}%
                    </td>
                    <td className="py-2 px-2 text-right text-sky-300">{a.beta.toFixed(2)}</td>
                    <td className="py-2 px-2 text-right text-slate-300">
                      {(a.capmExpectedReturn * 100).toFixed(2)}%
                    </td>
                    <td
                      className={`py-2 px-2 text-right ${
                        a.alpha >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {a.alpha >= 0 ? '+' : ''}
                      {(a.alpha * 100).toFixed(2)}%
                    </td>
                    <td className="py-2 pl-2 text-right text-teal-400">{a.sharpeRatio.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Asset Correlation Matrix
            </h3>
            <p className="text-xs text-slate-400">
              Cross-asset correlation driving variance reduction: σp² = wᵀΣw
            </p>
          </div>
          <CorrelationHeatmap symbols={portfolio.symbols} matrix={portfolio.corrMatrix} />
        </div>
      </div>

      <ExplainabilityPanel
        spec={{
          artifactCode: 'ARTIFACT 02 · QUANTIX PORTFOLIO INTELLIGENCE',
          title: 'Modern Portfolio Theory, CAPM & Diversification',
          formula: 'σp² = wᵀΣw   |   E(Ri) = Rf + βi(E(Rm) − Rf)   |   DR = (Σ wi σi) / σp',
          variables: `Active weights w across ${portfolio.symbols.join(', ')}; sample annualized covariance Σ; benchmark market return series for systematic beta βi.`,
          assumptions:
            'Investor utility follows U = E(Rp) − (A/2)σp² with risk aversion A = ' +
            riskAversion.toFixed(1) +
            '; cross-asset correlations reflect the historical estimation window.',
          methodology:
            'Computes exact Global Minimum Variance Portfolio (GMVP), Capital Market Line Tangency portfolio, 30-point Markowitz Efficient Frontier, and Jensen alphas against the market benchmark.',
          selectionRationale:
            `Tangency allocation maximizes the excess return-to-volatility slope (${portfolio.tangency.sharpeRatio.toFixed(3)}) along the Capital Market Line at Rf = ${(riskFreeRate * 100).toFixed(1)}%.`,
          financialMeaning:
            `Current portfolio achieves Diversification Ratio ${portfolio.diversificationRatio.toFixed(2)}x with systematic Beta ${portfolio.portfolioBeta.toFixed(2)} and Max Drawdown ${(portfolio.maxDrawdown * 100).toFixed(2)}%.`,
          limitations:
            'Historical correlation matrices can compress toward 1.0 during systemic liquidity crises; always pair Markowitz diagnostics with tail risk (VaR/CVaR) and Monte Carlo stress envelopes.',
        }}
      />
    </div>
  );
};
