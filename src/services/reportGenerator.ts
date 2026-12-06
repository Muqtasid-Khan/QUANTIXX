import type {
  IntegratedDecisionResult,
  MarketDataset,
  MlRunResult,
  VerificationTestResult,
} from '../types/quant';

export function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function generateResearchPdfReport(
  dataset: MarketDataset,
  integrated: IntegratedDecisionResult,
  mlRun: MlRunResult,
  verification: VerificationTestResult[]
) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxW = pageW - margin * 2;
  let y = 52;

  const ensureSpace = (needed = 60) => {
    if (y + needed > pageH - 48) {
      doc.addPage();
      y = 52;
    }
  };

  const addSectionTitle = (num: string, title: string) => {
    ensureSpace(44);
    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 118, 110);
    doc.text(`${num}. ${title}`, margin, y);
    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageW - margin, y);
    y += 14;
  };

  const addParagraph = (text: string, fontSize = 9.5) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(30, 41, 59);
    const lines = doc.splitTextToSize(text, maxW) as string[];
    ensureSpace(lines.length * (fontSize + 3.5) + 8);
    doc.text(lines, margin, y);
    y += lines.length * (fontSize + 3.5) + 6;
  };

  const addKeyValueRow = (label: string, val: string) => {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, margin + 210, y);
    y += 15;
  };

  // Header Banner
  doc.setFillColor(16, 28, 44);
  doc.rect(0, 0, pageW, 98, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(243, 240, 233);
  doc.text('QUANTIX — Quantitative Investment Intelligence Platform', margin, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(197, 166, 106);
  doc.text('Integrated Quantitative Finance & Investment Decision Support System  |  Developed by Muqtasid Khan', margin, 51);
  doc.setTextColor(216, 222, 229);
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 19)} UTC  |  Market: ${dataset.exchange}  |  Universe: ${integrated.selectedSymbols.join(', ')}`,
    margin,
    68
  );
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Provenance: ${dataset.sourceLabel}`, margin, 84);
  y = 118;

  // 1. Executive Summary
  addSectionTitle('01', 'Executive Summary');
  addParagraph(
    `This quantitative research report consolidates empirical analysis across ${integrated.selectedSymbols.length} securities (${integrated.selectedSymbols.join(', ')}) using Optimization Theory, Modern Portfolio Theory, Stochastic Calculus, and Machine Learning. Under the active ${integrated.optimization.config.objective.replace(/_/g, ' ')} formulation with initial capital ${dataset.currency} ${integrated.optimization.config.capital.toLocaleString()}, the optimal allocation achieves an expected annualized return of ${(integrated.portfolio.expectedReturn * 100).toFixed(2)}% at ${(integrated.portfolio.volatility * 100).toFixed(2)}% annualized volatility (Sharpe Ratio: ${integrated.portfolio.sharpeRatio.toFixed(3)}).`
  );

  // 2. Research Objective
  addSectionTitle('02', 'Research Objective');
  addParagraph(
    'To demonstrate an integrated institutional decision-support pipeline in which out-of-sample validated Machine Learning views inform expected return estimates, Portfolio Theory models covariance and CAPM risk premia, Numerical Optimization solves constrained allocations with verified KKT conditions, and Stochastic Calculus quantifies forward wealth uncertainty.'
  );

  // 3. Dataset Description
  addSectionTitle('03', 'Dataset Description & Provenance');
  addKeyValueRow('Dataset Name:', dataset.name);
  addKeyValueRow('Data Provenance:', dataset.sourceLabel);
  addKeyValueRow('Observation Window:', `${dataset.dates[0]} to ${dataset.dates[dataset.dates.length - 1]} (${dataset.dates.length} bars)`);
  addKeyValueRow('Annualization Convention:', `${dataset.tradingDaysPerYear} trading days/year`);
  addKeyValueRow('Missing Values Imputed:', String(dataset.missingValuesImputed));

  // 4. Mathematical Methodology
  addSectionTitle('04', 'Mathematical Methodology');
  addParagraph(
    'Portfolio Return: E(Rp) = sum(w_i * E(R_i)). Portfolio Variance: sigma_p^2 = w^T * Sigma * w. CAPM Equilibrium: E(R_i) = R_f + beta_i * (E(R_m) - R_f). Sharpe Ratio: S = (E(R_p) - R_f) / sigma_p. Utility: U = E(R_p) - (A/2)*sigma_p^2. Geometric Brownian Motion SDE: dS(t) = mu*S(t)dt + sigma*S(t)dW(t) discretized via exact Ito log-Euler scheme S(t+dt) = S(t)*exp[(mu - 0.5*sigma^2)dt + sigma*sqrt(dt)*Z].'
  );

  // 5. Optimization Formulation & KKT Diagnostics
  addSectionTitle('05', 'Optimization Formulation & KKT Diagnostics');
  addKeyValueRow('Objective Formula:', integrated.optimization.formulaLatex);
  addKeyValueRow('Solver Algorithm:', integrated.optimization.kkt.solverMethod);
  addKeyValueRow('Convergence Status:', `${integrated.optimization.kkt.converged ? 'Converged' : 'Max Iter'} (${integrated.optimization.kkt.iterations} iterations)`);
  addKeyValueRow('Primal Feasibility Error:', integrated.optimization.kkt.primalFeasibilityError.toExponential(3));
  addKeyValueRow('KKT Stationarity Residual:', integrated.optimization.kkt.stationarityResidual.toExponential(3));
  addKeyValueRow('Lagrange Multiplier (Budget):', integrated.optimization.kkt.budgetMultiplierLambda.toFixed(5));

  // 6. Portfolio Analysis & Weights Table
  addSectionTitle('06', 'Portfolio Allocation & CAPM Analysis');
  integrated.portfolio.assetStats.forEach((asset, idx) => {
    const wPct = (integrated.optimization.weights[idx] * 100).toFixed(2);
    addKeyValueRow(
      `${asset.symbol} (${asset.sector})`,
      `Weight: ${wPct}% | Return: ${(asset.annualReturn * 100).toFixed(2)}% | Vol: ${(asset.annualVolatility * 100).toFixed(2)}% | Beta: ${asset.beta.toFixed(2)}`
    );
  });
  addKeyValueRow('Diversification Ratio:', integrated.portfolio.diversificationRatio.toFixed(3));
  addKeyValueRow('Portfolio Beta vs Benchmark:', integrated.portfolio.portfolioBeta.toFixed(3));

  // 7. Stochastic Modelling
  addSectionTitle('07', 'Stochastic Calculus & Monte Carlo Simulation');
  addKeyValueRow('Stochastic Process:', integrated.stochastic.config.model.toUpperCase());
  addKeyValueRow('Horizon & Paths:', `${integrated.stochastic.config.horizonYears}Y, ${integrated.stochastic.config.numPaths} paths (Seed: ${integrated.stochastic.config.seed})`);
  addKeyValueRow('Mean Terminal Wealth:', `${dataset.currency} ${integrated.stochastic.summaryStats.meanTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
  addKeyValueRow('Median Terminal Wealth:', `${dataset.currency} ${integrated.stochastic.summaryStats.medianTerminal.toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
  addKeyValueRow('Probability of Positive Return:', `${(integrated.stochastic.summaryStats.probProfit * 100).toFixed(1)}%`);
  addKeyValueRow('Ito Convexity Drag (0.5 sigma^2):', `${(integrated.stochastic.summaryStats.itoConvexityDragAnnual * 100).toFixed(2)}% / year`);
  addKeyValueRow('Option Parity Check (BS vs MC Call):', `BS=${integrated.stochastic.optionPricing.bsCall.toFixed(2)} vs MC=${integrated.stochastic.optionPricing.mcCall.toFixed(2)}`);

  // 8 & 9. Machine Learning Methodology & Evaluation
  addSectionTitle('08', 'Machine Learning Methodology & Out-of-Sample Evaluation');
  addParagraph(
    `Target Security: ${mlRun.config.targetSymbol} | Task: ${mlRun.config.task.replace(/_/g, ' ')} | Chronological Split: ${mlRun.trainSamples} Train / ${mlRun.testSamples} Out-of-Sample Test observations (no random shuffling). Standardization fitted strictly on training data.`
  );
  mlRun.models.slice(0, 6).forEach((m) => {
    const scoreText =
      m.r2Oos !== undefined
        ? `RMSE: ${m.rmse?.toFixed(4)} | OOS R2: ${m.r2Oos.toFixed(4)} | Overfit Gap: ${m.overfittingGap.toFixed(3)}`
        : `Acc: ${((m.accuracy ?? 0) * 100).toFixed(1)}% | ROC-AUC: ${m.rocAuc?.toFixed(3)} | Overfit Gap: ${m.overfittingGap.toFixed(3)}`;
    addKeyValueRow(`${m.modelName}${m.modelId === mlRun.bestModelId ? ' *' : ''}`, scoreText);
  });
  addParagraph(`Model Assessment: ${mlRun.limitationsNote}`);

  // 10. Risk Analysis
  addSectionTitle('09', 'Tail Risk Analysis (VaR, Expected Shortfall, Drawdown)');
  addKeyValueRow('Daily Historical VaR (95%):', `${(integrated.var95.historicalVarPct * 100).toFixed(2)}% (${dataset.currency} ${integrated.var95.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })})`);
  addKeyValueRow('Daily Expected Shortfall CVaR (95%):', `${(integrated.var95.historicalCvarPct * 100).toFixed(2)}% (${dataset.currency} ${integrated.var95.historicalCvarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })})`);
  addKeyValueRow('Daily Parametric VaR (95%):', `${(integrated.var95.parametricVarPct * 100).toFixed(2)}%`);
  addKeyValueRow('Daily Historical VaR (99%):', `${(integrated.var99.historicalVarPct * 100).toFixed(2)}%`);
  addKeyValueRow('Historical Maximum Drawdown:', `${(integrated.portfolio.maxDrawdown * 100).toFixed(2)}%`);

  // 11. Strategy Comparison & Findings
  addSectionTitle('10', 'Strategy Comparison & Findings');
  integrated.strategyComparison.forEach((st) => {
    addKeyValueRow(
      st.name,
      `Ret: ${(st.expectedReturn * 100).toFixed(2)}% | Vol: ${(st.volatility * 100).toFixed(2)}% | Sharpe: ${st.sharpeRatio.toFixed(3)} | MDD: ${(st.maxDrawdown * 100).toFixed(2)}%`
    );
  });
  integrated.narrativeJustification.forEach((line) => addParagraph(`• ${line}`));

  // 12. Mathematical Verification Suite
  addSectionTitle('11', 'Automated Mathematical Verification Checks');
  verification.forEach((v) => {
    addKeyValueRow(`[${v.passed ? 'PASS' : 'WARN'}] ${v.name}`, `Observed: ${v.observed} (Expected: ${v.expected})`);
  });

  // 13 & 14. Limitations & Conclusion
  addSectionTitle('12', 'Limitations & Conclusion');
  integrated.modelConfidenceAndLimitations.forEach((lim) => addParagraph(`• ${lim}`));
  addParagraph(
    'Conclusion: QUANTIX demonstrates how Optimization Theory, Portfolio Theory, Stochastic Calculus, and Machine Learning operate cohesively on a unified market dataset. All allocations are presented strictly as quantitative decision-support under explicit assumptions rather than guaranteed investment outcomes.'
  );

  // Page footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, pageH - 34, pageW - margin, pageH - 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'QUANTIX — Quantitative Investment Intelligence Platform  |  Developed by Muqtasid Khan',
      margin,
      pageH - 20
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin - 48, pageH - 20);
  }

  doc.save(`QUANTIX_Research_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}
