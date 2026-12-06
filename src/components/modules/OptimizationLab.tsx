import React, { lazy } from 'react';
import { BookmarkPlus } from 'lucide-react';
import type { OptimizationConfig, OptimizationObjective, OptimizationResult } from '../../types/quant';
import { HorizontalBarChart, TimeSeriesChart } from '../charts/QuantCharts';
import { ExplainabilityPanel } from '../common/ExplainabilityPanel';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const OptimizationLandscape3D = lazy(() =>
  import('../three/OptimizationLandscape3D').then((m) => ({
    default: m.OptimizationLandscape3D,
  }))
);

interface OptimizationLabProps {
  config: OptimizationConfig;
  result: OptimizationResult;
  currency: string;
  onChangeConfig: (next: OptimizationConfig) => void;
  onApplyWeightsToPortfolio: (weights: number[]) => void;
  onSaveExperiment?: () => void;
}

const OBJECTIVES: { id: OptimizationObjective; label: string; category: string }[] = [
  { id: 'max_sharpe', label: 'Maximum Sharpe Ratio', category: 'Nonlinear Fractional (NLP)' },
  { id: 'min_variance', label: 'Minimum Variance', category: 'Quadratic Program (QP)' },
  { id: 'target_return', label: 'Min Risk for Target Return', category: 'Constrained QP (Aug. Lagrangian)' },
  { id: 'max_return_lp', label: 'Maximum Expected Return', category: 'Linear Program (LP)' },
  { id: 'utility_max', label: 'Utility Maximization', category: 'Convex QP + L1 Turnover' },
  { id: 'multi_objective', label: 'Multi-Objective Pareto', category: 'Scalarized Bi-Criteria' },
];

export const OptimizationLab: React.FC<OptimizationLabProps> = ({
  config,
  result,
  currency,
  onChangeConfig,
  onApplyWeightsToPortfolio,
  onSaveExperiment,
}) => {
  const update = (patch: Partial<OptimizationConfig>) => onChangeConfig({ ...config, ...patch });

  const allocItems = result.symbols.map((sym, i) => ({
    label: sym,
    value: result.weights[i],
    secondaryValue: result.equalWeights[i],
  }));

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Parameter & Constraint Controls */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-mono text-[#C5A66A]">ARTIFACT 01 — QUANTIX OPTIMIZER</div>
            <h2 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
              Optimization Formulation & KKT Solver
            </h2>
            <p className="text-xs text-[#D8DEE5]/75">
              Live numerical solvers (Simplex LP, Augmented Lagrangian QP, Armijo Projected Gradient NLP)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onSaveExperiment && (
              <button
                type="button"
                onClick={onSaveExperiment}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3 py-2 text-xs font-medium text-[#C5A66A] hover:bg-[#1E324B] transition-colors whitespace-nowrap"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save Experiment</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onApplyWeightsToPortfolio(result.weights)}
              className="rounded-lg bg-[#C5A66A] px-3.5 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
            >
              Apply Optimal Weights to Portfolio
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {OBJECTIVES.map((obj) => (
            <button
              key={obj.id}
              type="button"
              onClick={() => update({ objective: obj.id })}
              className={`min-w-0 p-2.5 rounded-lg border text-left transition-colors ${
                config.objective === obj.id
                  ? 'border-teal-500/50 bg-teal-500/12 text-teal-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold leading-tight">{obj.label}</div>
              <div className="text-[10px] text-slate-400 mt-1">{obj.category}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1.5">
            <span className="text-slate-400 block">Initial Capital ({currency})</span>
            <input
              type="number"
              min={1000}
              step={100000}
              value={config.capital}
              onChange={(e) => update({ capital: Math.max(1000, Number(e.target.value) || 1000000) })}
              className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-slate-100"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Risk-Free Rate (Rf)</span>
              <span className="font-mono text-slate-200">{(config.riskFreeRate * 100).toFixed(1)}%</span>
            </span>
            <input
              type="range"
              min={0.02}
              max={0.22}
              step={0.005}
              value={config.riskFreeRate}
              onChange={(e) => update({ riskFreeRate: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Target Annual Return</span>
              <span className="font-mono text-slate-200">{(config.targetReturn * 100).toFixed(1)}%</span>
            </span>
            <input
              type="range"
              min={0.08}
              max={0.45}
              step={0.01}
              value={config.targetReturn}
              onChange={(e) => update({ targetReturn: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Max Acceptable Volatility</span>
              <span className="font-mono text-slate-200">
                {(config.maxAcceptableVolatility * 100).toFixed(0)}%
              </span>
            </span>
            <input
              type="range"
              min={0.12}
              max={0.6}
              step={0.01}
              value={config.maxAcceptableVolatility}
              onChange={(e) => update({ maxAcceptableVolatility: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Min Weight Bound (l_i)</span>
              <span className="font-mono text-slate-200">{(config.minWeight * 100).toFixed(0)}%</span>
            </span>
            <input
              type="range"
              min={config.allowShortSelling ? -0.3 : 0}
              max={0.15}
              step={0.01}
              value={config.minWeight}
              onChange={(e) => update({ minWeight: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Max Weight Bound (u_i)</span>
              <span className="font-mono text-slate-200">{(config.maxWeight * 100).toFixed(0)}%</span>
            </span>
            <input
              type="range"
              min={0.15}
              max={1.0}
              step={0.05}
              value={config.maxWeight}
              onChange={(e) => update({ maxWeight: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Sector Cap</span>
              <span className="font-mono text-slate-200">{(config.sectorCap * 100).toFixed(0)}%</span>
            </span>
            <input
              type="range"
              min={0.25}
              max={1.0}
              step={0.05}
              value={config.sectorCap}
              onChange={(e) => update({ sectorCap: Number(e.target.value) })}
              className="w-full accent-teal-500"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-slate-400 flex justify-between">
              <span>Transaction Cost (bps) & Shorting</span>
              <span className="font-mono text-slate-200">{config.transactionCostBps} bps</span>
            </span>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={config.transactionCostBps}
                onChange={(e) => update({ transactionCostBps: Number(e.target.value) })}
                className="flex-1 accent-teal-500"
              />
              <label className="inline-flex items-center gap-1.5 text-slate-300 whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.allowShortSelling}
                  onChange={(e) =>
                    update({
                      allowShortSelling: e.target.checked,
                      minWeight: e.target.checked ? -0.2 : 0,
                    })
                  }
                  className="accent-teal-500"
                />
                <span>Short</span>
              </label>
            </div>
          </label>
        </div>

        {(config.objective === 'utility_max' || config.objective === 'multi_objective') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80 text-xs">
            {config.objective === 'utility_max' && (
              <label className="space-y-1">
                <span className="text-slate-400 flex justify-between">
                  <span>Risk Aversion Parameter (A)</span>
                  <span className="font-mono text-teal-300">{config.riskAversion.toFixed(1)}</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={0.5}
                  value={config.riskAversion}
                  onChange={(e) => update({ riskAversion: Number(e.target.value) })}
                  className="w-full accent-teal-500"
                />
              </label>
            )}
            {config.objective === 'multi_objective' && (
              <label className="space-y-1">
                <span className="text-slate-400 flex justify-between">
                  <span>Pareto Risk-vs-Return Weight (α)</span>
                  <span className="font-mono text-teal-300">{config.multiObjectiveAlpha.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.05}
                  value={config.multiObjectiveAlpha}
                  onChange={(e) => update({ multiObjectiveAlpha: Number(e.target.value) })}
                  className="w-full accent-teal-500"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Mathematical Formula + KKT Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Mathematical Program & Optimal Solution
          </h3>
          <div className="rounded-md bg-[#090D16] border border-slate-800 px-3.5 py-2.5 font-mono text-xs text-teal-300 overflow-x-auto">
            {result.formulaLatex}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div>
              <div className="text-[11px] text-slate-400">Optimal E(Rp)</div>
              <div className="font-mono text-base font-semibold text-emerald-400 tabular-nums">
                {(result.expectedReturn * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                1/N: {(result.equalWeightMetrics.expectedReturn * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Optimal Vol (σp)</div>
              <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                {(result.volatility * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                1/N: {(result.equalWeightMetrics.volatility * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Optimal Sharpe</div>
              <div className="font-mono text-base font-semibold text-teal-400 tabular-nums">
                {result.sharpeRatio.toFixed(3)}
              </div>
              <div className="text-[11px] font-mono text-slate-500">
                1/N: {result.equalWeightMetrics.sharpeRatio.toFixed(3)}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed pt-2 border-t border-slate-800/80">
            {result.interpretation}
          </p>
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            KKT Conditions & Lagrange Multiplier Diagnostics
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="border-b border-slate-800/70 pb-2">
              <div className="text-slate-400">Solver Method</div>
              <div className="font-medium text-slate-200 mt-0.5">{result.kkt.solverMethod}</div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="text-slate-400">Convergence Status</div>
              <div className="font-mono text-emerald-400 mt-0.5">
                {result.kkt.converged ? 'Converged' : 'Iteration Limit'} ({result.kkt.iterations} iters)
              </div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="text-slate-400">Stationarity Residual ||∇L||₂</div>
              <div className="font-mono tabular-nums text-slate-200 mt-0.5">
                {result.kkt.stationarityResidual.toExponential(3)}
              </div>
            </div>
            <div className="border-b border-slate-800/70 pb-2">
              <div className="text-slate-400">Primal Feasibility Error</div>
              <div className="font-mono tabular-nums text-slate-200 mt-0.5">
                {result.kkt.primalFeasibilityError.toExponential(3)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Budget Lagrange Multiplier (λ)</div>
              <div className="font-mono tabular-nums text-teal-300 mt-0.5">
                {result.kkt.budgetMultiplierLambda.toFixed(5)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Complementary Slackness</div>
              <div className="font-mono tabular-nums text-slate-200 mt-0.5">
                {result.kkt.complementarySlackness.toExponential(2)} (Dual Valid:{' '}
                {result.kkt.dualFeasibilityValid ? 'Yes' : 'Approx'})
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Allocation Chart + Convergence + Sensitivity */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Optimal vs Equally Weighted (1/N)
          </h3>
          <HorizontalBarChart
            items={allocItems}
            primaryLabel="Optimized Weight"
            secondaryLabel="Equal Weight (1/N)"
            allowNegative={config.allowShortSelling}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Optimizer Convergence Trajectory
          </h3>
          <p className="text-xs text-slate-400">Objective value & KKT projected gradient norm</p>
          <TimeSeriesChart
            labels={result.convergenceHistory.map((c) => `It ${c.iteration}`)}
            series={[
              {
                name: 'Gradient Norm',
                color: '#F59E0B',
                values: result.convergenceHistory.map((c) => c.gradNorm),
              },
              {
                name: 'Objective Value',
                color: '#14B8A6',
                values: result.convergenceHistory.map((c) => c.objective),
              },
            ]}
            height={210}
            valueFormatter={(v) => v.toFixed(3)}
          />
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Sensitivity Analysis: {result.sensitivityParamName}
          </h3>
          <p className="text-xs text-slate-400">Sharpe Ratio & Return across parameter sweep</p>
          <TimeSeriesChart
            labels={result.sensitivityCurve.map((s) =>
              result.sensitivityParamName.includes('Rf')
                ? `${(s.paramValue * 100).toFixed(1)}%`
                : s.paramValue.toFixed(2)
            )}
            series={[
              {
                name: 'Sharpe Ratio',
                color: '#10B981',
                values: result.sensitivityCurve.map((s) => s.sharpeRatio),
              },
              {
                name: 'Return %',
                color: '#38BDF8',
                values: result.sensitivityCurve.map((s) => s.expectedReturn * 10),
                dashed: true,
              },
            ]}
            height={210}
            valueFormatter={(v) => v.toFixed(2)}
          />
        </div>
      </div>

      {/* 3D Objective Function Surface & Gradient Trajectory */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              3D Objective Landscape & Gradient Trajectory
            </h3>
            <p className="text-xs text-[#D8DEE5]/75">
              Simplex slice across leading allocations showing the feasible box region and solver path to the KKT optimum
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#C5A66A]">Interactive Three.js Surface</span>
        </div>
        <LazyThreeSlot
          heightClass="h-[260px] sm:h-[320px] lg:h-[340px]"
          label="Loading 3D optimization surface…"
        >
          <OptimizationLandscape3D result={result} />
        </LazyThreeSlot>
      </div>

      <ExplainabilityPanel
        spec={{
          artifactCode: 'ARTIFACT 01 · QUANTIX OPTIMIZER',
          title: 'Constrained Optimization & KKT Verification',
          formula: result.formulaLatex,
          variables: `Weights w ∈ R^${result.symbols.length} (${result.symbols.join(', ')}), expected returns μ, covariance Σ, risk-free rate Rf = ${(config.riskFreeRate * 100).toFixed(1)}%, box bounds [${(config.minWeight * 100).toFixed(0)}%, ${(config.maxWeight * 100).toFixed(0)}%], sector cap ${(config.sectorCap * 100).toFixed(0)}%, turnover penalty ${config.transactionCostBps} bps.`,
          assumptions:
            'Estimated mean vector and sample covariance are positive semi-definite over the estimation window; budget sums exactly to 100% under frictionless rebalancing outside the explicit linear turnover penalty.',
          methodology: `${result.kkt.solverMethod} converged in ${result.kkt.iterations} iterations with stationarity residual ${result.kkt.stationarityResidual.toExponential(2)} and primal error ${result.kkt.primalFeasibilityError.toExponential(2)}.`,
          selectionRationale: result.interpretation,
          financialMeaning: `Achieves expected return ${(result.expectedReturn * 100).toFixed(2)}% at ${(result.volatility * 100).toFixed(2)}% volatility (Sharpe ${result.sharpeRatio.toFixed(3)}) versus equal-weight 1/N Sharpe ${result.equalWeightMetrics.sharpeRatio.toFixed(3)}.`,
          limitations:
            'Mean-variance optimization is sensitive to expected return estimation error; pair with Bayesian/ML shrinkage in Artifact 05 and box/sector constraints to prevent extreme corner allocations.',
        }}
      />
    </div>
  );
};
