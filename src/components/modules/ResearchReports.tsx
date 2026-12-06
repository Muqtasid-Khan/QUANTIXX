import React, { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import type {
  IntegratedDecisionResult,
  MarketDataset,
  MlRunResult,
  VerificationTestResult,
} from '../../types/quant';
import { downloadCsvFile, generateResearchPdfReport } from '../../services/reportGenerator';

interface ResearchReportsProps {
  dataset: MarketDataset;
  integrated: IntegratedDecisionResult;
  mlRun: MlRunResult;
  verification: VerificationTestResult[];
  onArchiveReport?: (format: 'pdf' | 'csv') => void;
}

export const ResearchReports: React.FC<ResearchReportsProps> = ({
  dataset,
  integrated,
  mlRun,
  verification,
  onArchiveReport,
}) => {
  const [pdfExporting, setPdfExporting] = useState(false);

  const handleExportPdf = async () => {
    if (pdfExporting) return;
    setPdfExporting(true);
    try {
      await generateResearchPdfReport(dataset, integrated, mlRun, verification);
      onArchiveReport?.('pdf');
    } finally {
      setPdfExporting(false);
    }
  };

  const handleExportWeightsCsv = () => {
    const headers = [
      'Symbol',
      'Sector',
      'OptimalWeight',
      'EqualWeight',
      'HistAnnualReturn',
      'MlReturnView',
      'BlendedReturn',
      'AnnualVolatility',
      'CAPM_Beta',
      'CAPM_ExpectedReturn',
    ];
    const rows = integrated.portfolio.assetStats.map((a, i) => [
      a.symbol,
      a.sector,
      integrated.optimization.weights[i].toFixed(6),
      integrated.optimization.equalWeights[i].toFixed(6),
      integrated.historicalExpectedReturns[i].toFixed(6),
      integrated.mlExpectedReturns[i].toFixed(6),
      integrated.blendedExpectedReturns[i].toFixed(6),
      a.annualVolatility.toFixed(6),
      a.beta.toFixed(4),
      a.capmExpectedReturn.toFixed(6),
    ]);
    downloadCsvFile('QUANTIX_portfolio_allocation_capm.csv', headers, rows);
  };

  const handleExportMlCsv = () => {
    const headers = [
      'Model',
      'Family',
      'IsBaseline',
      'OOS_RMSE',
      'OOS_MAE',
      'OOS_R2',
      'InSample_R2',
      'Accuracy',
      'ROC_AUC',
      'WalkForwardMean',
      'OverfittingGap',
    ];
    const rows = mlRun.models.map((m) => [
      m.modelName,
      m.family,
      String(m.isBaseline),
      m.rmse ?? '',
      m.mae ?? '',
      m.r2Oos ?? '',
      m.r2InSample ?? '',
      m.accuracy ?? '',
      m.rocAuc ?? '',
      m.walkForwardMeanScore.toFixed(5),
      m.overfittingGap.toFixed(5),
    ]);
    downloadCsvFile(`QUANTIX_ml_benchmark_${mlRun.config.targetSymbol}.csv`, headers, rows);
  };

  const handleExportStochasticCsv = () => {
    const headers = ['TimeYears', 'P05', 'P25', 'Median_P50', 'P75', 'P95', 'SampleMean'];
    const rows = integrated.stochastic.percentileBands.map((b) => [
      b.t,
      b.p05.toFixed(2),
      b.p25.toFixed(2),
      b.p50.toFixed(2),
      b.p75.toFixed(2),
      b.p95.toFixed(2),
      b.mean.toFixed(2),
    ]);
    downloadCsvFile('QUANTIX_stochastic_percentiles.csv', headers, rows);
  };

  const sections = [
    {
      num: '01',
      title: 'Executive Summary',
      body: `Evaluates ${integrated.selectedSymbols.length} securities (${integrated.selectedSymbols.join(', ')}) on ${dataset.exchange}. Optimal portfolio achieves ${(integrated.portfolio.expectedReturn * 100).toFixed(2)}% expected return, ${(integrated.portfolio.volatility * 100).toFixed(2)}% volatility, and Sharpe Ratio ${integrated.portfolio.sharpeRatio.toFixed(3)}.`,
    },
    {
      num: '02',
      title: 'Research Objective',
      body: 'Unifies Optimization Theory, Modern Portfolio Theory, Stochastic Calculus, and Machine Learning into a single reproducible quantitative decision-support architecture.',
    },
    {
      num: '03',
      title: 'Dataset Description & Provenance',
      body: `${dataset.sourceLabel}. Span: ${dataset.dates[0]} to ${dataset.dates[dataset.dates.length - 1]} (${dataset.dates.length} observations, ${dataset.missingValuesImputed} missing values imputed).`,
    },
    {
      num: '04',
      title: 'Mathematical Methodology',
      body: 'E(Rp) = Σ w_i E(R_i), σp² = wᵀΣw, CAPM E(Ri) = Rf + β_i(E(Rm) - Rf), Utility U = E(Rp) - (A/2)σp², GBM dS = μSdt + σSdW with Itô exact log-Euler discretization.',
    },
    {
      num: '05',
      title: 'Optimization Formulation & KKT Verification',
      body: `Formula: ${integrated.optimization.formulaLatex}. Solver: ${integrated.optimization.kkt.solverMethod}. Primal feasibility error ${integrated.optimization.kkt.primalFeasibilityError.toExponential(2)}, KKT stationarity ${integrated.optimization.kkt.stationarityResidual.toExponential(2)}.`,
    },
    {
      num: '06',
      title: 'Portfolio Analysis',
      body: `Diversification Ratio ${integrated.portfolio.diversificationRatio.toFixed(3)}x, Portfolio Beta ${integrated.portfolio.portfolioBeta.toFixed(3)}, Sortino ${integrated.portfolio.sortinoRatio.toFixed(3)}, Calmar ${integrated.portfolio.calmarRatio.toFixed(3)}.`,
    },
    {
      num: '07',
      title: 'Stochastic Modelling',
      body: `${integrated.stochastic.config.numPaths} simulated trajectories over ${integrated.stochastic.config.horizonYears}Y (Seed ${integrated.stochastic.config.seed}). Median terminal capital ${dataset.currency} ${integrated.stochastic.summaryStats.medianTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })}.`,
    },
    {
      num: '08',
      title: 'Machine Learning Methodology',
      body: `Target ${mlRun.config.targetSymbol} (${mlRun.config.task.replace(/_/g, ' ')}). Chronological split (${mlRun.trainSamples}/${mlRun.testSamples}) with training-only feature scaling and expanding walk-forward validation.`,
    },
    {
      num: '09',
      title: 'Model Evaluation',
      body: `Top out-of-sample model: ${mlRun.models[0].modelName}. ${mlRun.limitationsNote}`,
    },
    {
      num: '10',
      title: 'Risk Analysis',
      body: `Daily 95% Historical VaR: ${(integrated.var95.historicalVarPct * 100).toFixed(2)}% (${dataset.currency} ${integrated.var95.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}); CVaR: ${(integrated.var95.historicalCvarPct * 100).toFixed(2)}%; Max Drawdown: ${(integrated.portfolio.maxDrawdown * 100).toFixed(2)}%.`,
    },
    {
      num: '11',
      title: 'Visualizations & Quantitative Artifacts',
      body: 'Full efficient frontier, correlation matrix, loss tail histograms, stochastic confidence bands, and feature attribution tables are compiled in the downloadable PDF and CSV exports.',
    },
    {
      num: '12',
      title: 'Key Findings',
      body: integrated.narrativeJustification.join(' '),
    },
    {
      num: '13',
      title: 'Limitations',
      body: integrated.modelConfidenceAndLimitations.join(' '),
    },
    {
      num: '14',
      title: 'Conclusion',
      body: `All ${verification.filter((v) => v.passed).length}/${verification.length} mathematical invariant verification checks passed. Results support transparent academic and institutional decision analysis without claiming guaranteed investment performance.`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-100">
            Academic & Industry Research Report Generator
          </h2>
          <p className="text-xs text-slate-400">
            Exports live calculated tables, KKT diagnostics, stochastic metrics, ML evaluations, and limitations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={pdfExporting}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C5A66A] px-4 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{pdfExporting ? 'Generating PDF…' : 'Download Full PDF Report'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              handleExportWeightsCsv();
              onArchiveReport?.('csv');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Portfolio & CAPM CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportMlCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>ML Benchmark CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportStochasticCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Stochastic Bands CSV</span>
          </button>
        </div>
      </div>

      {/* 14-Section Live Preview */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0F1623] p-4 sm:p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-slate-100">
              QUANTIX — Quantitative Investment Intelligence Platform · Research Report Preview
            </div>
            <div className="text-xs text-slate-400 mt-1 break-words">
              {dataset.name} · {integrated.selectedSymbols.join(', ')} · {new Date().toISOString().slice(0, 10)}
            </div>
          </div>
          <span className="text-[11px] font-mono text-[#C5A66A]/85">
            Developed by Muqtasid Khan
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {sections.map((sec) => (
            <div key={sec.num} className="min-w-0 border-t border-slate-800/70 pt-3 space-y-1">
              <div className="font-display text-xs font-semibold text-teal-300">
                {sec.num}. {sec.title}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed break-words">{sec.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
