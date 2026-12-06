import React, { lazy, useRef, useState } from 'react';
import { ArrowRight, LogIn, UserCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { IntegratedDecisionResult, NavSectionId, VerificationTestResult } from '../../types/quant';
import { LazyThreeSlot } from '../three/LazyThreeSlot';

const FinancialGlobe3D = lazy(() =>
  import('../three/FinancialGlobe3D').then((m) => ({ default: m.FinancialGlobe3D }))
);
const FourEnginesSculpture3D = lazy(() =>
  import('../three/FourEnginesSculpture3D').then((m) => ({ default: m.FourEnginesSculpture3D }))
);

interface CinematicHeroProps {
  integrated: IntegratedDecisionResult;
  verification: VerificationTestResult[];
  currency: string;
  onEnterExplore: () => void;
  onEnterResearch: (targetSection?: NavSectionId) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const FIVE_ARTIFACTS: {
  code: string;
  name: string;
  discipline: string;
  summary: string;
  output: string;
  target: NavSectionId;
}[] = [
  {
    code: 'ARTIFACT 01',
    name: 'QUANTIX Optimizer',
    discipline: 'Optimization Theory',
    summary:
      'Linear, Nonlinear, and Quadratic Programming solvers with KKT stationarity residuals, sector caps, and transaction-cost penalties.',
    output: 'Optimal allocations + mathematical sensitivity proofs',
    target: 'optimization',
  },
  {
    code: 'ARTIFACT 02',
    name: 'QUANTIX Portfolio Intelligence',
    discipline: 'Modern Portfolio Theory',
    summary:
      'CAPM beta/alpha decomposition, Markowitz Efficient Frontier, Capital Market Line, diversification ratios, VaR, and Expected Shortfall.',
    output: '3D Risk–Return–Beta manifold & correlation network',
    target: 'portfolio',
  },
  {
    code: 'ARTIFACT 03',
    name: 'QUANTIX Stochastic Lab',
    discipline: 'Stochastic Calculus',
    summary:
      'Seeded Brownian Motion, exact Itô GBM, Euler-Maruyama SDE discretizations, Heston stochastic volatility, and Black-Scholes vs MC option pricing.',
    output: '3D stochastic trajectories & terminal wealth density',
    target: 'stochastic',
  },
  {
    code: 'ARTIFACT 04',
    name: 'QUANTIX Predictive Intelligence',
    discipline: 'Financial Machine Learning',
    summary:
      'Leakage-free feature engineering benchmarking Ridge, Lasso, RBF SVR, Random Forest, XGBoost-style, LightGBM-style, and MLP with walk-forward CV.',
    output: 'OOS metrics, SHAP attributions & 3D Jacobi PCA space',
    target: 'ml',
  },
  {
    code: 'ARTIFACT 05',
    name: 'QUANTIX Decision Intelligence',
    discipline: 'Integrated Flagship',
    summary:
      'Unites all four mathematical engines into a single workflow from data validation and ML views to optimal strategy comparison and PDF reports.',
    output: 'Consolidated investment strategy & audit report',
    target: 'integrated',
  },
];

interface PhotoCardProps {
  src: string;
  alt: string;
  kicker: string;
  title: string;
  description: string;
  ctaLabel: string;
  onAction: () => void;
}

const EditorialPhotoCard: React.FC<PhotoCardProps> = ({
  src,
  alt,
  kicker,
  title,
  description,
  ctaLabel,
  onAction,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="group relative overflow-hidden rounded-xl border border-[#263C52] bg-[#101C2C] flex flex-col">
      <div className="relative h-44 sm:h-52 overflow-hidden bg-gradient-to-br from-[#263C52] via-[#101C2C] to-[#0B1420]">
        {!imgError && (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#101C2C] via-[#101C2C]/35 to-transparent" />
      </div>
      <div className="flex-1 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="text-[11px] font-mono text-[#C5A66A]">{kicker}</div>
          <h3 className="font-editorial text-2xl font-semibold text-[#F3F0E9] leading-snug">
            {title}
          </h3>
          <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">{description}</p>
        </div>
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C5A66A] hover:text-[#DFC38D] transition-colors w-fit"
        >
          <span>{ctaLabel}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

export const CinematicHero: React.FC<CinematicHeroProps> = ({
  integrated,
  verification,
  currency,
  onEnterExplore,
  onEnterResearch,
  onOpenAuth,
}) => {
  const { user, profile } = useAuth();
  const [heroImgError, setHeroImgError] = useState(false);
  const heroParallaxRef = useRef<HTMLDivElement>(null);
  const passedCount = verification.filter((v) => v.passed).length;

  return (
    <div className="min-h-screen bg-[#101C2C] text-[#F3F0E9] quantix-panel-enter overflow-x-clip">
      {/* Clean Top Bar with Login / Sign Up Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#263C52]/90 bg-[#101C2C]/95 backdrop-blur-md px-3.5 sm:px-6 xl:px-10 py-3 sm:py-4">
        <div className="mx-auto max-w-[1380px] flex items-center justify-between gap-2 sm:gap-3 xl:gap-6">
          <a
            href="#top"
            className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-[#F3F0E9] whitespace-nowrap shrink-0"
          >
            QUANTIX
          </a>

          <nav className="hidden lg:flex items-center gap-4 xl:gap-7 text-xs font-medium text-[#D8DEE5]">
            <a href="#disciplines" className="hover:text-[#C5A66A] transition-colors whitespace-nowrap">
              Four Disciplines
            </a>
            <a href="#artifacts" className="hover:text-[#C5A66A] transition-colors whitespace-nowrap">
              Five Artifacts
            </a>
            <button
              type="button"
              onClick={onEnterExplore}
              className="hover:text-[#C5A66A] transition-colors whitespace-nowrap"
            >
              Guided Explore
            </button>
            <button
              type="button"
              onClick={() => onEnterResearch('executive')}
              className="hover:text-[#C5A66A] transition-colors whitespace-nowrap"
            >
              Research Terminal
            </button>
            <button
              type="button"
              onClick={() => onEnterResearch('about')}
              className="hover:text-[#C5A66A] transition-colors whitespace-nowrap"
            >
              About QUANTIX
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => onEnterResearch('workspace')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-[#F3F0E9] hover:border-[#C5A66A] whitespace-nowrap max-w-[130px] sm:max-w-none"
              >
                <UserCheck className="h-3.5 w-3.5 text-[#C5A66A] shrink-0" />
                <span className="truncate">
                  {profile?.displayName ?? user.email?.split('@')[0] ?? 'Workspace'}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium text-[#D8DEE5] hover:border-[#C5A66A] hover:text-[#F3F0E9] whitespace-nowrap"
                >
                  <LogIn className="h-3.5 w-3.5 text-[#C5A66A]" />
                  <span>Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-3 py-2 text-xs font-medium text-[#F3F0E9] hover:border-[#C5A66A] whitespace-nowrap"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#C5A66A]" />
                  <span>Sign Up</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onEnterExplore}
              className="rounded-lg bg-[#C5A66A] px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
            >
              Get Started
            </button>
          </div>
        </div>

        {/* Compact Mobile / Tablet Quick-Jump Nav */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden mt-2 pt-2 border-t border-[#263C52]/60 flex items-center gap-4 overflow-x-auto text-[11px] font-medium text-[#D8DEE5]/85"
        >
          <a href="#disciplines" className="hover:text-[#C5A66A] whitespace-nowrap shrink-0">
            Disciplines
          </a>
          <a href="#artifacts" className="hover:text-[#C5A66A] whitespace-nowrap shrink-0">
            Artifacts
          </a>
          <button
            type="button"
            onClick={onEnterExplore}
            className="hover:text-[#C5A66A] whitespace-nowrap shrink-0"
          >
            Explore
          </button>
          <button
            type="button"
            onClick={() => onEnterResearch('executive')}
            className="hover:text-[#C5A66A] whitespace-nowrap shrink-0"
          >
            Terminal
          </button>
          <button
            type="button"
            onClick={() => onEnterResearch('about')}
            className="hover:text-[#C5A66A] whitespace-nowrap shrink-0"
          >
            About
          </button>
        </nav>
      </header>

      {/* Hero Section */}
      <section
        id="top"
        onMouseMove={(e) => {
          const el = heroParallaxRef.current;
          if (!el) return;
          if (typeof window !== 'undefined' && !window.matchMedia('(pointer: fine)').matches) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / rect.width - 0.5;
          const ny = (e.clientY - rect.top) / rect.height - 0.5;
          el.style.transform = `translate3d(${(nx * -10).toFixed(1)}px, ${(ny * -8).toFixed(1)}px, 0) scale(1.04)`;
        }}
        className="relative overflow-hidden border-b border-[#263C52]"
      >
        <div
          ref={heroParallaxRef}
          className="absolute inset-0 bg-gradient-to-br from-[#263C52] via-[#101C2C] to-[#0A1320]"
          style={{
            transform: 'translate3d(0px, 0px, 0) scale(1.04)',
            transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            willChange: 'transform',
          }}
        >
          {!heroImgError && (
            <img
              src="/src/assets/images/hero_financial_skyline_1796485690512.jpg"
              alt="International financial district twilight skyline"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="h-full w-full object-cover opacity-30"
            />
          )}
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#101C2C] via-[#101C2C]/88 to-[#101C2C]/65" />

        <div className="relative z-10 mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10 py-10 sm:py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-5 sm:space-y-6 min-w-0">
              <div className="text-[11px] sm:text-xs font-mono text-[#C5A66A] leading-relaxed">
                <span>Quantitative Investment Intelligence Platform · Integrated Decision Support System</span>
              </div>

              <h1 className="font-editorial text-3xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.1] tracking-tight text-[#F3F0E9] max-w-xl">
                Quantitative Capital Intelligence Without Blind Spots
              </h1>

              <p className="text-sm sm:text-base text-[#D8DEE5] leading-relaxed max-w-xl">
                QUANTIX transforms Optimization Theory, Portfolio Theory, Stochastic Calculus, and
                Machine Learning into one transparent, explainable investment decision-support
                platform — built initially for the Pakistan Stock Exchange and architected for multi-market expansion.
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onEnterExplore}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#C5A66A] px-5 py-3 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors whitespace-nowrap"
                >
                  <span>Get Started (Guided Explore)</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onEnterResearch('executive')}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#C5A66A]/45 bg-[#16263A]/90 px-5 py-3 text-xs font-semibold text-[#F3F0E9] hover:border-[#C5A66A] transition-colors whitespace-nowrap"
                >
                  <span>Launch Full Research Terminal</span>
                </button>
              </div>

              <div className="text-[11px] text-[#D8DEE5]/60 pt-1 leading-relaxed">
                Simple to understand. Powerful to explore. Intelligent in execution. ·{' '}
                <span className="text-[#D8DEE5]/80">Developed by Muqtasid Khan</span>
              </div>
            </div>

            <div className="lg:col-span-6 min-w-0">
              <LazyThreeSlot
                eager
                heightClass="h-[260px] sm:h-[340px] lg:h-[440px]"
                label="Loading 3D global market globe…"
              >
                <FinancialGlobe3D heightClass="h-[260px] sm:h-[340px] lg:h-[440px]" />
              </LazyThreeSlot>
            </div>
          </div>

          {/* Live Calculated Telemetry Strip */}
          <div className="mt-10 sm:mt-12 grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-[#263C52] pt-6 sm:pt-8">
            <div>
              <div className="text-[11px] text-[#D8DEE5]/70">Integrated Expected Return</div>
              <div className="font-mono text-xl font-semibold text-emerald-400 tabular-nums mt-1">
                {(integrated.portfolio.expectedReturn * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] text-[#D8DEE5]/70 mt-0.5">
                Sharpe {integrated.portfolio.sharpeRatio.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8DEE5]/70">Daily Portfolio 95% VaR</div>
              <div className="font-mono text-xl font-semibold text-[#C5A66A] tabular-nums mt-1">
                {(integrated.var95.historicalVarPct * 100).toFixed(2)}%
              </div>
              <div className="text-[11px] text-[#D8DEE5]/70 mt-0.5">
                {currency} {integrated.var95.historicalVarAmount.toLocaleString(undefined, { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8DEE5]/70">Stochastic Median ({integrated.stochastic.config.horizonYears}Y)</div>
              <div className="font-mono text-xl font-semibold text-[#F3F0E9] tabular-nums mt-1">
                {currency}{' '}
                {integrated.stochastic.summaryStats.medianTerminal.toLocaleString(undefined, {
                  maximumFractionDigits: 0,
                })}
              </div>
              <div className="text-[11px] text-[#D8DEE5]/70 mt-0.5">
                {integrated.stochastic.config.numPaths} Seeded GBM Paths
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#D8DEE5]/70">Mathematical Verification</div>
              <div className="font-mono text-xl font-semibold text-emerald-400 tabular-nums mt-1">
                {passedCount}/{verification.length} Passed
              </div>
              <div className="text-[11px] text-[#D8DEE5]/70 mt-0.5">
                KKT · CAPM · Put-Call · OOS ML
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Four Mathematical Disciplines (3D Interactive Geometry) */}
      <section id="disciplines" className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10 py-12 sm:py-16 border-b border-[#263C52] space-y-6">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-mono text-[#C5A66A]">Four Mathematical Disciplines</div>
          <h2 className="font-editorial text-2xl sm:text-4xl font-semibold text-[#F3F0E9]">
            How Four University Disciplines Work Together
          </h2>
          <p className="text-sm text-[#D8DEE5]/80 leading-relaxed">
            Machine Learning extracts disciplined forecasts, Portfolio Theory measures diversification and risk,
            Optimization Theory solves exact allocation weights under constraints, and Stochastic Calculus maps future wealth uncertainty.
          </p>
        </div>

        <LazyThreeSlot
          heightClass="h-[250px] sm:h-[310px] lg:h-[340px]"
          label="Loading 3D discipline geometry…"
        >
          <FourEnginesSculpture3D onSelectEngine={(id) => onEnterResearch(id)} />
        </LazyThreeSlot>
      </section>

      {/* Section 3: Five Mandatory Core Artifacts */}
      <section id="artifacts" className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10 py-12 sm:py-16 border-b border-[#263C52] space-y-8">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-mono text-[#C5A66A]">Five Core Technical Artifacts</div>
          <h2 className="font-editorial text-2xl sm:text-4xl font-semibold text-[#F3F0E9]">
            Production Quantitative Engines
          </h2>
          <p className="text-sm text-[#D8DEE5]/80 leading-relaxed">
            Select any artifact to inspect its mathematical formulas, interactive 3D surface or network, and explainable diagnostics.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FIVE_ARTIFACTS.map((art) => (
            <div
              key={art.code}
              className="min-w-0 rounded-xl border border-[#263C52] bg-[#0C1624] p-5 flex flex-col justify-between gap-4 hover:border-[#C5A66A]/55 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#C5A66A]">
                  <span>{art.code}</span>
                  <span className="text-[#D8DEE5]/70">{art.discipline}</span>
                </div>
                <h3 className="font-editorial text-xl font-semibold text-[#F3F0E9]">{art.name}</h3>
                <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">{art.summary}</p>
              </div>
              <div className="pt-3 border-t border-[#263C52]/80 flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[#D8DEE5]/65 truncate">{art.output}</span>
                <button
                  type="button"
                  onClick={() => onEnterResearch(art.target)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#C5A66A] hover:underline shrink-0"
                >
                  <span>Open</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Institutional Environments */}
      <section id="environments" className="mx-auto max-w-[1380px] px-4 sm:px-6 lg:px-10 py-12 sm:py-16 space-y-8">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-mono text-[#C5A66A]">Institutional & Academic Rigor</div>
          <h2 className="font-editorial text-2xl sm:text-4xl font-semibold text-[#F3F0E9]">
            Built for Research Desks & Thesis Defense
          </h2>
          <p className="text-sm text-[#D8DEE5]/80 leading-relaxed">
            Every experiment separates sample demonstration series from user-uploaded CSV/Excel markets,
            persists saved portfolios to Firestore, and exports formal multi-section PDF research reports.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <EditorialPhotoCard
            src="/src/assets/images/trading_research_suite_1796485691736.jpg"
            alt="Institutional quantitative finance research suite at dusk"
            kicker="01 · Decision Architecture"
            title="Integrated Research Desk"
            description="Machine Learning return views feed Black-Litterman shrinkage, KKT optimization, and Monte Carlo wealth envelopes in one pipeline."
            ctaLabel="Open Decision Intelligence"
            onAction={() => onEnterResearch('integrated')}
          />
          <EditorialPhotoCard
            src="/src/assets/images/global_exchange_interior_1796485691744.jpg"
            alt="Modern financial exchange atrium interior"
            kicker="02 · Market Intelligence"
            title="PSX & Cloud Dataset Management"
            description="Inspect multi-sector Pakistan Stock Exchange series or upload custom CSV/Excel workbooks and save them across sessions."
            ctaLabel="Open Market Intelligence"
            onAction={() => onEnterResearch('market')}
          />
          <EditorialPhotoCard
            src="/src/assets/images/financial_architecture_facade_1796485691835.jpg"
            alt="Modern obsidian and bronze financial tower facade"
            kicker="03 · Verification & Reports"
            title="Audit-Ready Documentation"
            description="Export 14-section academic PDF reports, CSV diagnostics, and inspect live KKT, CAPM, and Put-Call Parity invariant checks."
            ctaLabel="Open Research & Reports"
            onAction={() => onEnterResearch('reports')}
          />
        </div>
      </section>

      <footer className="border-t border-[#263C52] px-4 sm:px-6 lg:px-10 pt-6 pb-20 sm:pb-6 text-xs text-[#D8DEE5]/65">
        <div className="mx-auto max-w-[1380px] flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-[#F3F0E9] font-medium">
              QUANTIX — Quantitative Investment Intelligence Platform
            </div>
            <div className="text-[11px] text-[#D8DEE5]/60">
              Integrated Quantitative Finance &amp; Investment Decision Support System · Developed by Muqtasid Khan
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <span>Optimization · Portfolio Theory · Stochastic Calculus · Machine Learning</span>
            <button
              type="button"
              onClick={() => onEnterResearch('about')}
              className="text-[#C5A66A] hover:underline font-medium"
            >
              About QUANTIX
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
