import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  FileText,
  Globe2,
  Layers,
  PieChart,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import type { MarketDataset, NavSectionId } from '../../types/quant';

interface AboutQuantixProps {
  dataset: MarketDataset;
  onNavigate: (id: NavSectionId) => void;
}

const DISCIPLINES = [
  {
    code: '01 · Optimization Theory',
    icon: Sliders,
    text: 'Constrained Quadratic, Linear, and Nonlinear Programming via Armijo projected gradient descent, Augmented Lagrangian multipliers, and explicit KKT stationarity diagnostics.',
  },
  {
    code: '02 · Portfolio Theory',
    icon: PieChart,
    text: 'Markowitz Mean–Variance Efficient Frontier, Capital Market Line, CAPM systematic beta/alpha decomposition, risk parity, and Historical, Parametric, and Monte Carlo VaR / Expected Shortfall.',
  },
  {
    code: '03 · Stochastic Calculus',
    icon: Activity,
    text: 'Seeded Brownian Motion, exact Itô log-Euler Geometric Brownian Motion, Arithmetic Brownian Motion, Heston Stochastic Volatility, and Black–Scholes vs Monte Carlo option pricing.',
  },
  {
    code: '04 · Machine Learning',
    icon: BrainCircuit,
    text: 'Strictly chronological out-of-sample benchmarking across Ridge, Lasso, RBF SVR/SVC, CART, Random Forest, gradient-boosted ensembles, KNN, and 2-Layer MLP with permutation importance and 3D PCA.',
  },
];

export const AboutQuantix: React.FC<AboutQuantixProps> = ({ dataset, onNavigate }) => {
  return (
    <div className="space-y-6 quantix-panel-enter">
      {/* Brand & Core Positioning Hero */}
      <section className="rounded-xl border border-[#C5A66A]/35 bg-[#101C2C] p-4 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#263C52] pb-5">
          <div className="space-y-2 max-w-3xl min-w-0">
            <div className="text-[11px] font-mono text-[#C5A66A]">
              QUANTITATIVE INVESTMENT INTELLIGENCE PLATFORM
            </div>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight text-[#F3F0E9]">
              QUANTIX
            </h2>
            <p className="text-sm font-medium text-[#D8DEE5]">
              Integrated Quantitative Finance &amp; Investment Decision Support System
            </p>
          </div>

          <div className="rounded-lg border border-[#263C52] bg-[#0B1523] px-4 py-3 text-left sm:text-right space-y-0.5">
            <div className="text-[11px] font-mono text-[#D8DEE5]/65">Founder &amp; Developer</div>
            <div className="text-xs font-semibold text-[#F3F0E9]">Developed by Muqtasid Khan</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
          <div className="min-w-0 lg:col-span-7 space-y-3">
            <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">Product Mission</h3>
            <p className="text-xs sm:text-sm text-[#D8DEE5]/85 leading-relaxed">
              QUANTIX transforms advanced mathematical and computational methods into practical,
              explainable investment intelligence for financial researchers, portfolio managers,
              brokerage firms, asset management companies, and investment professionals.
            </p>
            <p className="text-xs sm:text-sm text-[#D8DEE5]/80 leading-relaxed">
              Rather than presenting isolated formulas or black-box forecasts, every analytical
              stage communicates across a shared quantitative data layer — linking validated market
              series, Machine Learning return and volatility estimates, Portfolio Theory risk models,
              KKT-verified Mathematical Optimization, Stochastic Calculus wealth simulations, and
              audit-ready research reporting.
            </p>
          </div>

          <div className="min-w-0 lg:col-span-5 rounded-xl border border-[#263C52] bg-[#0B1523] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C5A66A]">
              <Globe2 className="h-4 w-4" />
              <span>Real-World Market Application &amp; Extensibility</span>
            </div>
            <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">
              The Pakistan Stock Exchange (PSX) serves as the initial market application,
              reflecting multi-sector equities across Energy, Banking, Fertilizer, Cement,
              Technology, Power, and Pharmaceuticals.
            </p>
            <p className="text-xs text-[#D8DEE5]/75 leading-relaxed">
              The underlying <span className="font-mono text-[#F3F0E9]">MarketDataset</span> contract
              decouples exchange calendars, currencies, benchmarks, and OHLCV time series from all
              four mathematical engines so regional and international equity or multi-asset markets
              can be integrated cleanly via CSV/Excel uploads or additional market adapters.
            </p>
            <div className="pt-2 border-t border-[#263C52]/80 flex items-center justify-between text-[11px] font-mono text-[#D8DEE5]/70">
              <span>Active Exchange</span>
              <span className="text-[#C5A66A]">{dataset.exchange}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Four Integrated Disciplines */}
      <section className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-6 space-y-5">
        <div className="space-y-1">
          <div className="text-[11px] font-mono text-[#C5A66A]">PRODUCT ARCHITECTURE</div>
          <h3 className="font-editorial text-2xl font-semibold text-[#F3F0E9]">
            Four Mathematical Disciplines in One Decision-Support System
          </h3>
          <p className="text-xs text-[#D8DEE5]/80">
            Real numerical engines, explicit assumptions, reproducible seeds, and out-of-sample discipline.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DISCIPLINES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.code}
                className="min-w-0 rounded-xl border border-[#263C52] bg-[#0B1523] p-4 sm:p-5 space-y-2.5"
              >
                <div className="flex items-center gap-2 text-xs font-mono text-[#C5A66A]">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.code}</span>
                </div>
                <p className="text-xs text-[#D8DEE5]/85 leading-relaxed">{item.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Product Standard & Research Integrity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="min-w-0 lg:col-span-7 rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-[#C5A66A]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>RESEARCH INTEGRITY &amp; PRODUCT STANDARD</span>
          </div>
          <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
            Mathematical Rigor, Transparency &amp; Honest Provenance
          </h3>
          <ul className="space-y-2 text-xs text-[#D8DEE5]/80 leading-relaxed list-disc pl-4">
            <li>
              <strong className="text-[#F3F0E9]">Explicit Data Provenance:</strong> Built-in PSX
              datasets are clearly labeled as sample demonstration series, strictly separated from
              user-uploaded CSV and Excel market data.
            </li>
            <li>
              <strong className="text-[#F3F0E9]">Zero Leakage &amp; Honest Baselines:</strong>{' '}
              Machine Learning models train and scale exclusively on chronological past observations
              and are benchmarked against naive baselines without inflating accuracy claims.
            </li>
            <li>
              <strong className="text-[#F3F0E9]">Decision-Support Conditioning:</strong> All
              portfolio weights, VaR estimates, and stochastic envelopes state model assumptions and
              limitations clearly without fabricating partnerships, endorsements, or guaranteed returns.
            </li>
          </ul>
        </div>

        <div className="min-w-0 lg:col-span-5 rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="text-[11px] font-mono text-[#C5A66A]">DEVELOPER INFORMATION</div>
            <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">
              Project Governance
            </h3>
            <div className="space-y-2 pt-1 text-xs">
              <div className="flex flex-wrap justify-between gap-2 border-b border-[#263C52]/70 pb-1.5">
                <span className="text-[#D8DEE5]/70">Brand &amp; Platform</span>
                <span className="font-semibold text-[#F3F0E9]">QUANTIX</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2 border-b border-[#263C52]/70 pb-1.5">
                <span className="text-[#D8DEE5]/70">Product Name</span>
                <span className="text-[#F3F0E9] sm:text-right">Quantitative Investment Intelligence Platform</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2 border-b border-[#263C52]/70 pb-1.5">
                <span className="text-[#D8DEE5]/70">Founder &amp; Developer</span>
                <span className="font-semibold text-[#C5A66A]">Developed by Muqtasid Khan</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-[#D8DEE5]/70">Initial Market</span>
                <span className="text-[#F3F0E9]">Pakistan Stock Exchange (Extensible)</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('integrated')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A66A] px-3.5 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Decision Intelligence</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('methodology')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-3.5 py-2 text-xs font-medium text-[#D8DEE5] hover:border-[#C5A66A] hover:text-[#F3F0E9]"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#C5A66A]" />
              <span>Methodology &amp; Verification</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-3.5 py-2 text-xs font-medium text-[#D8DEE5] hover:border-[#C5A66A] hover:text-[#F3F0E9]"
            >
              <FileText className="h-3.5 w-3.5 text-[#C5A66A]" />
              <span>PDF Reports</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
