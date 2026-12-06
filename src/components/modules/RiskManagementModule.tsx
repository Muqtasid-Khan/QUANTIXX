import React from 'react';
import type { ConfidenceLevel, PortfolioMetrics, VarBreakdown } from '../../types/quant';
import { HistogramChart, TimeSeriesChart } from '../charts/QuantCharts';

interface RiskManagementModuleProps {
  portfolio: PortfolioMetrics;
  varBreakdown: VarBreakdown;
  confidence: ConfidenceLevel;
  horizonDays: number;
  capital: number;
  currency: string;
  onChangeConfidence: (c: ConfidenceLevel) => void;
  onChangeHorizon: (days: number) => void;
}

export const RiskManagementModule: React.FC<RiskManagementModuleProps> = ({
  portfolio,
  varBreakdown,
  confidence,
  horizonDays,
  capital,
  currency,
  onChangeConfidence,
  onChangeHorizon,
}) => {
  const confOptions: ConfidenceLevel[] = [0.95, 0.99, 0.995];
  const horizonOptions = [1, 5, 10, 21];

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Tail Risk, VaR & Expected Shortfall (CVaR) Engine
          </h2>
          <p className="text-xs text-slate-400">
            Evaluated on {currency} {capital.toLocaleString()} portfolio exposure · 252-day annualization
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 mr-1">Confidence:</span>
            {confOptions.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onChangeConfidence(c)}
                className={`px-3 py-1.5 rounded-md font-mono transition-colors ${
                  confidence === c
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {(c * 100).toFixed(1)}%
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 mr-1">Horizon:</span>
            {horizonOptions.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onChangeHorizon(h)}
                className={`px-3 py-1.5 rounded-md font-mono transition-colors ${
                  horizonDays === h
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {h}D
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* VaR Comparison Table + Assumptions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="min-w-0 xl:col-span-2 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            VaR & Expected Shortfall Methodology Comparison ({(confidence * 100).toFixed(1)}%, {horizonDays}-Day)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs font-mono tabular-nums">
              <thead className="border-b border-slate-800 text-slate-400 font-sans">
                <tr>
                  <th className="py-2 pr-4">Methodology</th>
                  <th className="py-2 px-3 text-right">VaR (%)</th>
                  <th className="py-2 px-3 text-right">VaR ({currency})</th>
                  <th className="py-2 px-3 text-right">Expected Shortfall CVaR (%)</th>
                  <th className="py-2 pl-3 text-right">CVaR ({currency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                <tr>
                  <td className="py-2.5 pr-4 font-sans font-medium text-slate-200">
                    Historical Simulation
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-400">
                    {(varBreakdown.historicalVarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {varBreakdown.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-rose-400">
                    {(varBreakdown.historicalCvarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-200">
                    {varBreakdown.historicalCvarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans font-medium text-slate-200">
                    Parametric (Gaussian Variance-Covariance)
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-400">
                    {(varBreakdown.parametricVarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {varBreakdown.parametricVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-rose-400">
                    {(varBreakdown.parametricCvarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-200">
                    {(varBreakdown.parametricCvarPct * capital).toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-sans font-medium text-slate-200">
                    Correlated Monte Carlo (5,000 Cholesky Draws)
                  </td>
                  <td className="py-2.5 px-3 text-right text-amber-400">
                    {(varBreakdown.monteCarloVarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-200">
                    {varBreakdown.monteCarloVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="py-2.5 px-3 text-right text-rose-400">
                    {(varBreakdown.monteCarloCvarPct * 100).toFixed(2)}%
                  </td>
                  <td className="py-2.5 pl-3 text-right text-slate-200">
                    {(varBreakdown.monteCarloCvarPct * capital).toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-400 leading-relaxed space-y-1">
            <div>
              <strong className="text-slate-200">Model Assumptions:</strong> Historical VaR preserves empirical skewness and fat tails without distributional assumptions, while Parametric VaR assumes i.i.d. Normal returns scaled by √h. Expected Shortfall (CVaR) measures average loss conditional on breaching the VaR threshold, satisfying subadditivity as a coherent risk measure.
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Risk-Adjusted & Drawdown Summary
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono tabular-nums">
            <div className="border-b border-slate-800/70 pb-2">
              <div className="font-sans text-slate-400">Max Drawdown</div>
              <div className="text-base font-semibold text-rose-400 mt-0.5">
                {(portfolio.maxDrawdown * 100).toFixed(2)}%
              </div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="font-sans text-slate-400">Sortino Ratio</div>
              <div className="text-base font-semibold text-teal-400 mt-0.5">
                {portfolio.sortinoRatio.toFixed(3)}
              </div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="font-sans text-slate-400">Calmar Ratio</div>
              <div className="text-base font-semibold text-slate-100 mt-0.5">
                {portfolio.calmarRatio.toFixed(3)}
              </div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="font-sans text-slate-400">Portfolio Beta</div>
              <div className="text-base font-semibold text-sky-300 mt-0.5">
                {portfolio.portfolioBeta.toFixed(3)}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            VaR loss distribution tail (right-side shaded bars) highlights observations exceeding the{' '}
            {(confidence * 100).toFixed(1)}% historical loss quantile.
          </p>
        </div>
      </div>

      {/* Loss Distribution + Rolling Vol + Underwater Drawdown */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
        <h3 className="font-display text-sm font-semibold text-slate-100">
          Historical Portfolio Loss Distribution & Tail Exceedances ({horizonDays}-Day Scaled)
        </h3>
        <HistogramChart
          bins={varBreakdown.lossDistributionBins.map((b) => ({
            binStart: b.binStart * 100,
            binEnd: b.binEnd * 100,
            value: b.count,
            highlight: b.isTail,
          }))}
          xFormatter={(v) => `${v.toFixed(1)}%`}
          thresholdMarker={{
            xValue: varBreakdown.historicalVarPct * 100,
            label: `VaR ${(varBreakdown.historicalVarPct * 100).toFixed(2)}%`,
            color: '#EF4444',
          }}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Rolling Annualized Volatility (21-Day vs 63-Day)
          </h3>
          <TimeSeriesChart
            labels={portfolio.rollingVol63.map((r) => r.date)}
            series={[
              {
                name: '21D Rolling Vol',
                color: '#F59E0B',
                values: portfolio.rollingVol21.slice(-portfolio.rollingVol63.length).map((r) => r.vol * 100),
              },
              {
                name: '63D Rolling Vol',
                color: '#14B8A6',
                values: portfolio.rollingVol63.map((r) => r.vol * 100),
              },
            ]}
            valueFormatter={(v) => `${v.toFixed(1)}%`}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Underwater Portfolio Drawdown Profile
          </h3>
          <TimeSeriesChart
            labels={portfolio.drawdownSeries.map((d) => d.date)}
            series={[
              {
                name: 'Drawdown (%)',
                color: '#EF4444',
                values: portfolio.drawdownSeries.map((d) => d.drawdown * 100),
              },
            ]}
            zeroLine
            areaFillColor="rgba(239, 68, 68, 0.14)"
            valueFormatter={(v) => `${v.toFixed(1)}%`}
          />
        </div>
      </div>
    </div>
  );
};
