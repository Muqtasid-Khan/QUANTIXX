import React, { lazy, useState } from 'react';
import { BookmarkPlus } from 'lucide-react';
import type { MarketDataset, MlConfig, MlRunResult, MlTaskType } from '../../types/quant';
import { HorizontalBarChart, TimeSeriesChart } from '../charts/QuantCharts';
import { ExplainabilityPanel } from '../common/ExplainabilityPanel';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const MlPcaProjection3D = lazy(() =>
  import('../three/MlPcaProjection3D').then((m) => ({ default: m.MlPcaProjection3D }))
);
const NeuralNetwork3D = lazy(() =>
  import('../three/NeuralNetwork3D').then((m) => ({ default: m.NeuralNetwork3D }))
);

interface MachineLearningLabProps {
  dataset: MarketDataset;
  config: MlConfig;
  result: MlRunResult;
  onChangeConfig: (next: MlConfig) => void;
  onSaveExperiment?: () => void;
}

const TASKS: { id: MlTaskType; label: string; kind: string }[] = [
  { id: 'return_regression', label: 'Forward Return Prediction', kind: 'Regression' },
  { id: 'volatility_forecast', label: 'Realized Volatility Forecast', kind: 'Regression' },
  { id: 'direction_classification', label: 'Market Trend Direction', kind: 'Classification' },
  { id: 'risk_regime_classification', label: 'High-Risk Regime Detection', kind: 'Classification' },
];

export const MachineLearningLab: React.FC<MachineLearningLabProps> = ({
  dataset,
  config,
  result,
  onChangeConfig,
  onSaveExperiment,
}) => {
  const [selectedModelId, setSelectedModelId] = useState<string>(result.bestModelId);
  const [view3D, setView3D] = useState<'pca' | 'neural'>('pca');
  const inspectedModel =
    result.models.find((m) => m.modelId === selectedModelId) ??
    result.models.find((m) => m.modelId === result.bestModelId) ??
    result.models[0];

  const isClassification =
    config.task === 'direction_classification' || config.task === 'risk_regime_classification';

  const update = (patch: Partial<MlConfig>) => onChangeConfig({ ...config, ...patch });

  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Task & Hyperparameter Controls */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono text-[#C5A66A]">ARTIFACT 04 — QUANTIX PREDICTIVE INTELLIGENCE</div>
            <h2 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
              Financial Machine Learning & Explainable AI Laboratory
            </h2>
            <p className="text-xs text-[#D8DEE5]/75">
              Strict chronological split ({result.trainSamples} train / {result.testSamples} unseen test) ·{' '}
              {result.tuningSummary.validationMethod} (Suggested L2={result.tuningSummary.recommendedL2}, Depth={result.tuningSummary.recommendedDepth})
            </p>
          </div>
          {onSaveExperiment && (
            <button
              type="button"
              onClick={onSaveExperiment}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3 py-2 text-xs font-medium text-[#C5A66A] hover:bg-[#1E324B] whitespace-nowrap"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Save Experiment</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {TASKS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => update({ task: t.id })}
              className={`p-2.5 rounded-lg border text-left transition-colors ${
                config.task === t.id
                  ? 'border-teal-500/50 bg-teal-500/12 text-teal-200'
                  : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="text-xs font-semibold">{t.label}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{t.kind}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400 block">Target Security</span>
            <select
              value={config.targetSymbol}
              onChange={(e) => update({ targetSymbol: e.target.value })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100"
            >
              {dataset.securities.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Horizon (Days)</span>
            <select
              value={config.forecastHorizonDays}
              onChange={(e) => update({ forecastHorizonDays: Number(e.target.value) })}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-slate-100"
            >
              {[1, 5, 10, 21].map((d) => (
                <option key={d} value={d}>
                  {d}D
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">
              Train Split ({(config.trainRatio * 100).toFixed(0)}%)
            </span>
            <input
              type="range"
              min={0.6}
              max={0.85}
              step={0.05}
              value={config.trainRatio}
              onChange={(e) => update({ trainRatio: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Ridge L2 (λ={config.l2Lambda})</span>
            <input
              type="range"
              min={0.1}
              max={25}
              step={0.5}
              value={config.l2Lambda}
              onChange={(e) => update({ l2Lambda: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Ensemble Trees ({config.nEstimators})</span>
            <input
              type="range"
              min={8}
              max={40}
              step={4}
              value={config.nEstimators}
              onChange={(e) => update({ nEstimators: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 block">Tree Max Depth ({config.maxDepth})</span>
            <input
              type="range"
              min={2}
              max={6}
              step={1}
              value={config.maxDepth}
              onChange={(e) => update({ maxDepth: Number(e.target.value) })}
              className="w-full accent-teal-500 mt-2"
            />
          </label>
        </div>
      </div>

      {/* Honest Baseline & Overfitting Check Banner */}
      <div
        className={`rounded-lg border px-4 py-3 text-xs leading-relaxed ${
          result.beatsBaseline
            ? 'border-teal-700/50 bg-teal-950/25 text-teal-100'
            : 'border-amber-700/50 bg-amber-950/25 text-amber-100'
        }`}
      >
        <span className="font-semibold">Out-of-Sample Validation Notice: </span>
        {result.limitationsNote}
      </div>

      {/* Out-of-Sample Model Comparison Table */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Model Benchmark (Ranked Strictly by Out-of-Sample Generalization)
          </h3>
          <span className="text-[11px] text-slate-400">Click any row to inspect diagnostics & XAI</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs font-mono tabular-nums">
            <thead className="bg-[#151E2E] text-slate-400 font-sans border-b border-slate-800">
              {isClassification ? (
                <tr>
                  <th className="px-4 py-2.5">Algorithm</th>
                  <th className="px-3 py-2.5">Family</th>
                  <th className="px-3 py-2.5 text-right">Accuracy</th>
                  <th className="px-3 py-2.5 text-right">Precision</th>
                  <th className="px-3 py-2.5 text-right">Recall</th>
                  <th className="px-3 py-2.5 text-right">F1</th>
                  <th className="px-3 py-2.5 text-right">ROC-AUC</th>
                  <th className="px-3 py-2.5 text-right">WF CV AUC</th>
                  <th className="px-4 py-2.5 text-right">Overfit Gap</th>
                </tr>
              ) : (
                <tr>
                  <th className="px-4 py-2.5">Algorithm</th>
                  <th className="px-3 py-2.5">Family</th>
                  <th className="px-3 py-2.5 text-right">OOS MAE</th>
                  <th className="px-3 py-2.5 text-right">OOS RMSE</th>
                  <th className="px-3 py-2.5 text-right">OOS R²</th>
                  <th className="px-3 py-2.5 text-right">In-Sample R²</th>
                  <th className="px-3 py-2.5 text-right">WF CV R²</th>
                  <th className="px-4 py-2.5 text-right">Overfit Gap</th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {result.models.map((m) => {
                const isBest = m.modelId === result.bestModelId;
                const isSelected = m.modelId === inspectedModel.modelId;
                return (
                  <tr
                    key={m.modelId}
                    onClick={() => setSelectedModelId(m.modelId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-slate-800/70' : 'hover:bg-slate-900/60'
                    }`}
                  >
                    <td className="px-4 py-2.5 font-sans font-medium text-slate-100">
                      {m.modelName}
                      {isBest && <span className="ml-2 text-[11px] text-teal-400">· Top OOS</span>}
                      {m.isBaseline && <span className="ml-2 text-[11px] text-slate-400">· Baseline</span>}
                    </td>
                    <td className="px-3 py-2.5 font-sans text-slate-400">{m.family}</td>
                    {isClassification ? (
                      <>
                        <td className="px-3 py-2.5 text-right text-slate-200">
                          {((m.accuracy ?? 0) * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {((m.precision ?? 0) * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {((m.recall ?? 0) * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {((m.f1 ?? 0) * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-teal-300 font-semibold">
                          {(m.rocAuc ?? 0).toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {m.walkForwardMeanScore.toFixed(3)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right ${
                            m.overfittingGap > 0.2 ? 'text-amber-400' : 'text-slate-300'
                          }`}
                        >
                          {m.overfittingGap.toFixed(3)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2.5 text-right text-slate-200">{m.mae?.toFixed(4)}</td>
                        <td className="px-3 py-2.5 text-right text-teal-300 font-semibold">
                          {m.rmse?.toFixed(4)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right ${
                            (m.r2Oos ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {m.r2Oos?.toFixed(4)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-400">
                          {m.r2InSample?.toFixed(4)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">
                          {m.walkForwardMeanScore.toFixed(3)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right ${
                            m.overfittingGap > 0.2 ? 'text-amber-400' : 'text-slate-300'
                          }`}
                        >
                          {m.overfittingGap.toFixed(3)}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Diagnostic Visualizations & Explainable AI */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            {isClassification
              ? `${inspectedModel.modelName} — ROC Curve & Confusion Matrix`
              : `${inspectedModel.modelName} — Out-of-Sample Actual vs Predicted`}
          </h3>
          {isClassification && inspectedModel.rocCurve ? (
            <div className="space-y-4">
              <TimeSeriesChart
                labels={inspectedModel.rocCurve.map((p) => `FPR ${p.fpr.toFixed(2)}`)}
                series={[
                  {
                    name: `ROC (AUC ${inspectedModel.rocAuc?.toFixed(3)})`,
                    color: '#14B8A6',
                    values: inspectedModel.rocCurve.map((p) => p.tpr),
                  },
                  {
                    name: 'Random Baseline',
                    color: '#64748B',
                    values: inspectedModel.rocCurve.map((p) => p.fpr),
                    dashed: true,
                  },
                ]}
                height={200}
              />
              {inspectedModel.confusionMatrix && (
                <div className="grid grid-cols-2 gap-2 text-xs font-mono text-center pt-2 border-t border-slate-800">
                  <div className="rounded bg-slate-900 p-2">
                    TN: <span className="text-emerald-400">{inspectedModel.confusionMatrix[0][0]}</span>
                  </div>
                  <div className="rounded bg-slate-900 p-2">
                    FP: <span className="text-amber-400">{inspectedModel.confusionMatrix[0][1]}</span>
                  </div>
                  <div className="rounded bg-slate-900 p-2">
                    FN: <span className="text-amber-400">{inspectedModel.confusionMatrix[1][0]}</span>
                  </div>
                  <div className="rounded bg-slate-900 p-2">
                    TP: <span className="text-emerald-400">{inspectedModel.confusionMatrix[1][1]}</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <TimeSeriesChart
              labels={inspectedModel.datesTest}
              series={[
                { name: 'Actual OOS', color: '#94A3B8', values: inspectedModel.actualTest },
                { name: 'Predicted OOS', color: '#14B8A6', values: inspectedModel.predictedTest },
              ]}
              zeroLine
              height={230}
              valueFormatter={(v) => `${(v * 100).toFixed(1)}%`}
            />
          )}
        </div>

        <div className="min-w-0 rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 space-y-5">
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Explainable AI: OOS Permutation Feature Importance
            </h3>
            <HorizontalBarChart
              items={inspectedModel.featureImportances.slice(0, 6).map((f) => ({
                label: f.feature,
                value: f.importance,
              }))}
            />
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800/80">
            <h4 className="font-display text-xs font-semibold text-slate-200">
              Local SHAP-Style Attributions (Latest Observation Forecast:{' '}
              <span className="font-mono text-teal-300">
                {isClassification
                  ? `${(inspectedModel.nextForecastValue * 100).toFixed(1)}% Prob`
                  : `${(inspectedModel.nextForecastValue * 100).toFixed(2)}%`}
              </span>
              )
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono tabular-nums">
              {inspectedModel.latestSampleContributions.slice(0, 6).map((c) => (
                <div
                  key={c.feature}
                  className="flex items-center justify-between border-b border-slate-800/60 pb-1"
                >
                  <span className="text-slate-400 truncate pr-2">{c.feature}</span>
                  <span className={c.contribution >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {c.contribution >= 0 ? '+' : ''}
                    {(c.contribution * 100).toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3D PCA Dimensionality Reduction & Neural Topology */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              {view3D === 'pca'
                ? '3D Principal Component Projection (11D → 3D Feature Space)'
                : '3D Predictive Feature & Synaptic Architecture'}
            </h3>
            <p className="text-xs text-[#D8DEE5]/75">
              {view3D === 'pca'
                ? `Orthogonal Jacobi PCA reduction capturing ${result.pcaProjection.cumulativeExplainedPct.toFixed(1)}% of standardized variance across ${result.featureNames.length} technical predictors`
                : `Input nodes scale dynamically by out-of-sample permutation importance for ${config.targetSymbol}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] p-1 text-xs">
            <button
              type="button"
              onClick={() => setView3D('pca')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                view3D === 'pca' ? 'bg-[#C5A66A] text-[#101C2C]' : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              3D PCA Space
            </button>
            <button
              type="button"
              onClick={() => setView3D('neural')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                view3D === 'neural' ? 'bg-[#C5A66A] text-[#101C2C]' : 'text-[#D8DEE5]/75 hover:text-[#F3F0E9]'
              }`}
            >
              Neural Topology
            </button>
          </div>
        </div>
        <LazyThreeSlot
          heightClass="h-[270px] sm:h-[340px] lg:h-[360px]"
          label="Loading 3D ML visualization…"
        >
          {view3D === 'pca' ? (
            <MlPcaProjection3D pca={result.pcaProjection} task={config.task} />
          ) : (
            <NeuralNetwork3D model={inspectedModel} />
          )}
        </LazyThreeSlot>
      </div>

      <ExplainabilityPanel
        spec={{
          artifactCode: 'ARTIFACT 04 · QUANTIX PREDICTIVE INTELLIGENCE',
          title: `${inspectedModel.modelName} (${config.targetSymbol})`,
          formula: isClassification
            ? 'P(y=1 | x) evaluated via Walk-Forward ROC-AUC & F1 with training-only z-score standardization'
            : 'y_{t+h} = f_θ(Lag Returns, SMA Ratios, Realized Vol, RSI-14, Volume Z-Score) evaluated via OOS RMSE & R²',
          variables: `11 leakage-free features engineered from ${config.targetSymbol} over ${result.totalSamples} observations (${result.trainSamples} chronological train / ${result.testSamples} unseen holdout test).`,
          assumptions:
            'Chronological ordering is strictly preserved (no future peeking); feature scaling parameters are fitted solely on training subsets inside each walk-forward fold.',
          methodology:
            'Benchmarks OLS, Ridge, Lasso, RBF Kernel SVR/SVC, CART, Random Forest, XGBoost-style Gradient Boosting, LightGBM-style Histogram Boosting, KNN, and 2-Layer MLP against a naive baseline.',
          selectionRationale: result.limitationsNote,
          financialMeaning: `Top permutation driver is ${inspectedModel.featureImportances[0]?.feature ?? 'N/A'} (${((inspectedModel.featureImportances[0]?.importance ?? 0) * 100).toFixed(1)}% share). Overfitting gap (In-Sample minus OOS) is ${inspectedModel.overfittingGap.toFixed(3)}.`,
          limitations:
            'Short-horizon equity returns have inherently low signal-to-noise ratios; models failing to outperform the naive baseline should receive minimal Black-Litterman view weight in Artifact 05.',
        }}
      />
    </div>
  );
};
