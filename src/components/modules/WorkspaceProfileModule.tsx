import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Database, FileText, FlaskConical, FolderCheck, LogOut, MailCheck, Trash2, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { parseMarketUploadFile } from '../../services/dataParser';
import {
  deleteUserDataset,
  deleteUserExperiment,
  deleteUserPortfolio,
  deleteUserReportRecord,
  listUserDatasets,
  listUserExperiments,
  listUserPortfolios,
  listUserReports,
  type AnalysisExperimentRecord,
  type GeneratedReportRecord,
  type InteractionTier,
  type SavedDatasetRecord,
  type SavedPortfolioRecord,
  type UserRole,
} from '../../services/workspaceService';
import type { MarketDataset } from '../../types/quant';

const AuthPortal = lazy(() =>
  import('../auth/AuthPortal').then((m) => ({ default: m.AuthPortal }))
);

interface WorkspaceProfileModuleProps {
  onLoadPortfolioWeights: (symbols: string[], weights: number[], capital: number) => void;
  onLoadCloudDataset: (dataset: MarketDataset) => void;
  refreshNonce: number;
}

export const WorkspaceProfileModule: React.FC<WorkspaceProfileModuleProps> = ({
  onLoadPortfolioWeights,
  onLoadCloudDataset,
  refreshNonce,
}) => {
  const { user, profile, saveProfile, resendVerificationEmail, logout } = useAuth();
  const [tab, setTab] = useState<'portfolios' | 'experiments' | 'datasets' | 'reports'>('portfolios');
  const [portfolios, setPortfolios] = useState<SavedPortfolioRecord[]>([]);
  const [experiments, setExperiments] = useState<AnalysisExperimentRecord[]>([]);
  const [datasets, setDatasets] = useState<SavedDatasetRecord[]>([]);
  const [reports, setReports] = useState<GeneratedReportRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [institution, setInstitution] = useState(profile?.institution ?? '');
  const [role, setRole] = useState<UserRole>(profile?.role ?? 'researcher');
  const [preferredMode, setPreferredMode] = useState<InteractionTier>(profile?.preferredMode ?? 'explore');
  const [defaultCapital, setDefaultCapital] = useState<number>(profile?.defaultCapital ?? 10_000_000);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setInstitution(profile.institution);
      setRole(profile.role);
      setPreferredMode(profile.preferredMode);
      setDefaultCapital(profile.defaultCapital);
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [pfs, exps, dss, reps] = await Promise.all([
          listUserPortfolios(user.uid),
          listUserExperiments(user.uid),
          listUserDatasets(user.uid),
          listUserReports(user.uid),
        ]);
        if (!active) return;
        setPortfolios(pfs);
        setExperiments(exps);
        setDatasets(dss);
        setReports(reps);
      } catch (err) {
        if (active) {
          setStatusMsg(err instanceof Error ? err.message : 'Could not load cloud workspace items.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadAll();
    return () => {
      active = false;
    };
  }, [user, refreshNonce]);

  if (!user) {
    return (
      <div className="py-6 flex justify-center">
        <Suspense
          fallback={
            <div className="w-full max-w-md rounded-2xl border border-[#263C52] bg-[#101C2C] p-6 text-center text-xs font-mono text-[#D8DEE5]/70">
              Loading sign-in portal…
            </div>
          }
        >
          <AuthPortal
            isModal
            protectedNotice="Individual User Workspace & Profile is a protected route. Sign in with Google or email credentials to access your saved portfolios, datasets, and experiment ledger."
          />
        </Suspense>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await saveProfile({ displayName, institution, role, preferredMode, defaultCapital });
      setStatusMsg('Researcher profile synchronized to Firestore.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const handleReloadDataset = async (rec: SavedDatasetRecord) => {
    try {
      const file = new File([rec.csvPayload], `${rec.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.csv`, {
        type: 'text/csv',
      });
      const parsed = await parseMarketUploadFile(file);
      onLoadCloudDataset({
        ...parsed.dataset,
        name: rec.name,
        exchange: rec.exchange,
        currency: rec.currency,
        sourceType: rec.sourceType,
      });
      setStatusMsg(`Loaded dataset "${rec.name}" into active analytical engine.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to reload saved dataset.');
    }
  };

  return (
    <div className="space-y-6 quantix-panel-enter">
      {!user.emailVerified && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-200">
            <MailCheck className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              Verify your email ({user.email}) or switch to Google Sign-In to enable Firestore cloud writes.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              void resendVerificationEmail()
                .then(() => setStatusMsg('Verification email sent.'))
                .catch((err) =>
                  setStatusMsg(err instanceof Error ? err.message : 'Unable to send verification email.')
                )
            }
            className="rounded-lg bg-[#C5A66A] px-3 py-1.5 font-semibold text-[#101C2C]"
          >
            Resend Verification Email
          </button>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-lg border border-[#C5A66A]/45 bg-[#16263A] px-4 py-2.5 text-xs text-[#F3F0E9]">
          {statusMsg}
        </div>
      )}

      {/* User Profile Card */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#263C52] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 shrink-0 rounded-full bg-[#263C52] border border-[#C5A66A]/40 flex items-center justify-center text-[#C5A66A]">
              <UserCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-editorial text-lg font-semibold text-[#F3F0E9]">
                Researcher Profile & Cloud Preferences
              </h2>
              <div className="text-[11px] font-mono text-[#D8DEE5]/70 truncate">
                {user.email} · UID {user.uid.slice(0, 10)}…
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void logout().catch((err) =>
                setStatusMsg(err instanceof Error ? err.message : 'Unable to sign out right now.')
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#263C52] bg-[#0B1523] px-3 py-1.5 text-xs font-medium text-[#D8DEE5] hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-[#D8DEE5]/75 block">Display Name</span>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded border border-[#263C52] bg-[#0B1523] px-2.5 py-2 text-[#F3F0E9]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[#D8DEE5]/75 block">Institution / Desk</span>
            <input
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="w-full rounded border border-[#263C52] bg-[#0B1523] px-2.5 py-2 text-[#F3F0E9]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[#D8DEE5]/75 block">Role</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded border border-[#263C52] bg-[#0B1523] px-2.5 py-2 text-[#F3F0E9]"
            >
              <option value="researcher">Quantitative Researcher</option>
              <option value="analyst">Financial Analyst</option>
              <option value="portfolio_manager">Portfolio Manager</option>
              <option value="student">Academic Scholar</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[#D8DEE5]/75 block">Preferred Mode</span>
            <select
              value={preferredMode}
              onChange={(e) => setPreferredMode(e.target.value as InteractionTier)}
              className="w-full rounded border border-[#263C52] bg-[#0B1523] px-2.5 py-2 text-[#F3F0E9]"
            >
              <option value="discover">Discover</option>
              <option value="explore">Explore (Guided)</option>
              <option value="research">Research (Full)</option>
            </select>
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full rounded-lg bg-[#C5A66A] px-3 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E]"
            >
              Save Profile
            </button>
          </div>
        </div>
      </form>

      {/* Workspace Ledger Tabs */}
      <div className="rounded-xl border border-[#263C52] bg-[#101C2C] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#263C52] pb-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { id: 'portfolios' as const, label: `Saved Portfolios (${portfolios.length})`, icon: FolderCheck },
              { id: 'experiments' as const, label: `Experiments (${experiments.length})`, icon: FlaskConical },
              { id: 'datasets' as const, label: `Datasets (${datasets.length})`, icon: Database },
              { id: 'reports' as const, label: `Reports Archive (${reports.length})`, icon: FileText },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    tab === t.id
                      ? 'bg-[#C5A66A] text-[#101C2C]'
                      : 'bg-[#0B1523] text-[#D8DEE5] border border-[#263C52] hover:border-[#C5A66A]/50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          {loading && <span className="text-[11px] font-mono text-[#C5A66A]">Syncing Firestore…</span>}
        </div>

        {tab === 'portfolios' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {portfolios.length === 0 ? (
              <div className="text-xs text-[#D8DEE5]/70 col-span-full py-4">
                No portfolios saved yet. Use "Save" inside Portfolio Intelligence or Explore mode.
              </div>
            ) : (
              portfolios.map((pf) => (
                <div key={pf.id} className="min-w-0 rounded-xl border border-[#263C52] bg-[#0B1523] p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F3F0E9]">{pf.name}</div>
                      <div className="text-[11px] font-mono text-[#D8DEE5]/70 break-words">
                        {pf.exchange} · {pf.symbols.join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteUserPortfolio(pf.id).then(() =>
                          setPortfolios((prev) => prev.filter((x) => x.id !== pf.id))
                        )
                      }
                      className="p-1 text-[#D8DEE5]/50 hover:text-rose-400"
                      aria-label="Delete saved portfolio"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                    <div>
                      <span className="text-[10px] text-[#D8DEE5]/60 block">E(R)</span>
                      <span className="text-emerald-400">{(pf.expectedReturn * 100).toFixed(2)}%</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#D8DEE5]/60 block">Vol</span>
                      <span className="text-[#F3F0E9]">{(pf.volatility * 100).toFixed(2)}%</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#D8DEE5]/60 block">Sharpe</span>
                      <span className="text-[#C5A66A]">{pf.sharpeRatio.toFixed(3)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoadPortfolioWeights(pf.symbols, pf.weights, pf.capital)}
                    className="rounded-md bg-[#263C52] px-3 py-1.5 text-xs font-medium text-[#F3F0E9] hover:bg-[#314E6B]"
                  >
                    Load Allocation into Terminal
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'experiments' && (
          <div className="space-y-2.5">
            {experiments.length === 0 ? (
              <div className="text-xs text-[#D8DEE5]/70 py-4">
                No experiments logged yet. Click "Save Experiment" inside any of the 5 artifacts.
              </div>
            ) : (
              experiments.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#C5A66A]">
                      <span>ARTIFACT: {exp.artifactId.toUpperCase()}</span>
                      <span>·</span>
                      <span>Seed {exp.seed}</span>
                      <span>·</span>
                      <span>{exp.datasetName}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#F3F0E9]">{exp.title}</div>
                    <p className="text-xs text-[#D8DEE5]/75">{exp.summary}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono">
                      <div className="text-[10px] text-[#D8DEE5]/60">{exp.primaryMetricLabel}</div>
                      <div className="text-sm font-semibold text-emerald-400">{exp.primaryMetricValue}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteUserExperiment(exp.id).then(() =>
                          setExperiments((prev) => prev.filter((x) => x.id !== exp.id))
                        )
                      }
                      className="p-1.5 text-[#D8DEE5]/50 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'datasets' && (
          <div className="space-y-2.5">
            {datasets.length === 0 ? (
              <div className="text-xs text-[#D8DEE5]/70 py-4">
                No datasets saved to cloud yet. Click "Save Dataset to Cloud" inside Market Intelligence.
              </div>
            ) : (
              datasets.map((ds) => (
                <div
                  key={ds.id}
                  className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-[#F3F0E9]">{ds.name}</div>
                    <div className="text-xs font-mono text-[#D8DEE5]/75">
                      {ds.exchange} ({ds.currency}) · {ds.symbolCount} symbols · {ds.observationCount} sessions
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReloadDataset(ds)}
                      className="rounded-md bg-[#263C52] px-3 py-1.5 text-xs font-medium text-[#F3F0E9] hover:bg-[#314E6B]"
                    >
                      Load into Workspace
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteUserDataset(ds.id).then(() =>
                          setDatasets((prev) => prev.filter((x) => x.id !== ds.id))
                        )
                      }
                      className="p-1.5 text-[#D8DEE5]/50 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-2.5">
            {reports.length === 0 ? (
              <div className="text-xs text-[#D8DEE5]/70 py-4">
                No archived reports yet. Exporting PDF or CSV in Research & Reports logs an audit entry here.
              </div>
            ) : (
              reports.map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-[#263C52] bg-[#0B1523] p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono text-[#C5A66A]">
                      {rep.format.toUpperCase()} · {rep.datasetName}
                    </div>
                    <div className="text-sm font-semibold text-[#F3F0E9]">{rep.title}</div>
                    <p className="text-xs text-[#D8DEE5]/75">{rep.summary}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono text-xs tabular-nums">
                    <div>Sharpe {rep.sharpeRatio.toFixed(3)}</div>
                    <div>E(R) {(rep.expectedReturn * 100).toFixed(1)}%</div>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteUserReportRecord(rep.id).then(() =>
                          setReports((prev) => prev.filter((x) => x.id !== rep.id))
                        )
                      }
                      className="p-1.5 text-[#D8DEE5]/50 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
