import React, { lazy } from 'react';
import { CheckCircle2, AlertTriangle, Play } from 'lucide-react';
import type { VerificationTestResult } from '../../types/quant';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const FourEnginesSculpture3D = lazy(() =>
  import('../three/FourEnginesSculpture3D').then((m) => ({ default: m.FourEnginesSculpture3D }))
);

interface MethodologyDocsProps {
  verification: VerificationTestResult[];
  onRerunVerification: () => void;
}

export const MethodologyDocs: React.FC<MethodologyDocsProps> = ({
  verification,
  onRerunVerification,
}) => {
  const passedCount = verification.filter((v) => v.passed).length;

  const docs = [
    {
      subject: '01. Optimization Theory & KKT Conditions',
      formulas: [
        'Objective (Markowitz QP):  min_w  (1/2) wᵀΣw   s.t.  1ᵀw = 1,  wᵀμ >= R_target,  l <= w <= u',
        'Lagrangian:  L(w, λ, ν, η) = f(w) + λ(1 - 1ᵀw) - νᵀ(w - l) - ηᵀ(u - w)',
        'KKT Stationarity:  ∇f(w*) - λ1 - ν + η = 0,  ν_i >= 0,  η_i >= 0,  ν_i(w_i - l_i) = 0',
      ],
      notes:
        'Long-only and capped allocations project each Armijo backtracking gradient step onto the box-constrained simplex via exact bisection on the budget dual multiplier λ. Target-return constraints use an Augmented Lagrangian multiplier update.',
    },
    {
      subject: '02. Portfolio Theory, CAPM & Coherent Risk',
      formulas: [
        'Expected Return:  E(Rp) = Σ w_i E(R_i)    |    Variance:  σp² = wᵀΣw    |    Sharpe = (E(Rp) - Rf) / σp',
        'CAPM:  E(R_i) = Rf + β_i(E(Rm) - Rf),  β_i = Cov(R_i, Rm) / Var(Rm)',
        'Quadratic Utility:  U = E(Rp) - (A/2)σp²    |    252-day annualization:  μ_ann = 252 μ_d,  σ_ann = √252 σ_d',
      ],
      notes:
        'Value at Risk (VaR) is computed via Historical Simulation (empirical loss quantile), Parametric Variance-Covariance (Φ⁻¹(α)σ - μ), and Correlated Cholesky Monte Carlo (5,000 draws). Expected Shortfall (CVaR) averages tail losses exceeding VaR.',
    },
    {
      subject: '03. Stochastic Calculus, Itô’s Lemma & Option Pricing',
      formulas: [
        'GBM SDE:  dS(t) = μS(t)dt + σS(t)dW(t)',
        'Itô Exact Log-Euler:  S(t+Δt) = S(t) exp[(μ - σ²/2)Δt + σ√Δt Z],  Z ~ N(0, 1)',
        'Heston SV:  dS = μS dt + √v S dW₁,   dv = κ(θ - v)dt + ξ√v dW₂,   Corr(dW₁, dW₂) = ρ',
      ],
      notes:
        'Itô’s Lemma applied to f(S) = ln S introduces the -0.5σ² convexity drag term. European Call and Put prices are computed analytically via Black-Scholes-Merton and compared against risk-neutral antithetic Monte Carlo simulation.',
    },
    {
      subject: '04. Machine Learning & Leakage-Free Validation',
      formulas: [
        'Features (causal at t):  lagged returns r_{t-1,5,21}, SMA ratios, realized vol_{10,21}, RSI-14, volume Z-score',
        'Ridge:  min_w ||Xw - y||₂² + λ||w||₂²    |    Lasso:  min_w (1/2n)||Xw - y||₂² + λ||w||₁',
        'Validation:  Chronological Train/Test split + Expanding-Window Walk-Forward CV',
      ],
      notes:
        'Standardization scalers are fit strictly on training partitions to eliminate look-ahead bias. Every algorithm (OLS, Ridge, Lasso, CART, Random Forest, Regularized Gradient Boosting, KNN, MLP) is benchmarked against a naive baseline strictly on out-of-sample metrics.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* 3D Four Mathematical Engines Interactive Sculpture */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
            Geometric Architecture of the Four Mathematical Engines
          </h2>
          <p className="text-xs text-[#D8DEE5]/75">
            Interactive 3D representation of Optimization, Portfolio Theory, Stochastic Calculus, and Machine Learning
          </p>
        </div>
        <LazyThreeSlot
          heightClass="h-[250px] sm:h-[300px]"
          label="Loading 3D discipline geometry…"
        >
          <FourEnginesSculpture3D heightClass="h-[250px] sm:h-[300px]" />
        </LazyThreeSlot>
      </div>

      {/* Mathematical Verification Suite */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-[#F3F0E9]">
              Live Mathematical Invariant & Verification Suite
            </h2>
            <p className="text-xs text-[#D8DEE5]/75">
              Automated numerical checks executed directly against live engine state ({passedCount}/
              {verification.length} passing)
            </p>
          </div>
          <button
            type="button"
            onClick={onRerunVerification}
            className="inline-flex items-center gap-2 rounded-lg bg-[#C5A66A] px-3.5 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Re-run Verification Tests</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs font-mono tabular-nums">
            <thead className="border-b border-slate-800 text-slate-400 font-sans">
              <tr>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 px-3">Discipline</th>
                <th className="py-2 px-3">Mathematical Invariant</th>
                <th className="py-2 px-3 text-right">Observed</th>
                <th className="py-2 px-3 text-right">Expected</th>
                <th className="py-2 pl-3 text-right">Tolerance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {verification.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3">
                    {t.passed ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" /> PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-400">
                        <AlertTriangle className="h-3.5 w-3.5" /> CHECK
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 font-sans text-slate-300">{t.category}</td>
                  <td className="py-2.5 px-3 font-sans text-slate-100">{t.name}</td>
                  <td className="py-2.5 px-3 text-right text-teal-300">{t.observed}</td>
                  <td className="py-2.5 px-3 text-right text-slate-300">{t.expected}</td>
                  <td className="py-2.5 pl-3 text-right text-slate-400">{t.tolerance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mathematical Documentation Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {docs.map((d) => (
          <div key={d.subject} className="min-w-0 rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F3F0E9]">{d.subject}</h3>
            <div className="space-y-1.5">
              {d.formulas.map((f, i) => (
                <div
                  key={i}
                  className="rounded bg-[#0B1523] border border-[#263C52]/80 px-3 py-2 font-mono text-[11px] text-[#C5A66A] overflow-x-auto"
                >
                  {f}
                </div>
              ))}
            </div>
            <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">{d.notes}</p>
          </div>
        ))}
      </div>

      {/* Technical Project Information & Multi-Market Architecture */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#263C52] pb-3">
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
              Project Information &amp; Multi-Market System Architecture
            </h3>
            <p className="text-xs text-[#D8DEE5]/75">
              QUANTIX — Quantitative Investment Intelligence Platform · Integrated Quantitative Finance &amp; Investment Decision Support System
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#C5A66A]">Developed by Muqtasid Khan</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#D8DEE5]/80 leading-relaxed">
          <div className="space-y-1">
            <div className="font-semibold text-[#F3F0E9]">Initial Market &amp; Extensibility</div>
            <p>
              Configured initially for Pakistan Stock Exchange (PSX) equities while keeping all
              mathematical engines exchange-agnostic via the standardized MarketDataset schema for
              multi-market expansion and custom CSV/Excel workbooks.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-[#F3F0E9]">Reproducibility &amp; Validation</div>
            <p>
              Every Monte Carlo draw uses deterministic Mulberry32 PRNG seeds, optimization runs
              report KKT stationarity residuals, and ML models use strict chronological partitions.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-semibold text-[#F3F0E9]">Governance &amp; Attribution</div>
            <p>
              Founder &amp; Developer: Muqtasid Khan. Designed for financial researchers, portfolio
              managers, brokerages, asset management firms, and academic evaluation without
              fabricated metrics or endorsements.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
