import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { DataSourceType, MarketDataset } from '../types/quant';

export type UserRole = 'researcher' | 'analyst' | 'student' | 'portfolio_manager';
export type InteractionTier = 'discover' | 'explore' | 'research';
export type ArtifactId = 'optimizer' | 'portfolio' | 'stochastic' | 'ml' | 'decision';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  institution: string;
  role: UserRole;
  preferredMode: InteractionTier;
  defaultCapital: number;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface SavedPortfolioRecord {
  id: string;
  ownerId: string;
  name: string;
  exchange: string;
  sourceLabel: string;
  symbols: string[];
  weights: number[];
  expectedReturn: number;
  volatility: number;
  sharpeRatio: number;
  capital: number;
  notes: string;
  createdAtMs: number;
}

export interface AnalysisExperimentRecord {
  id: string;
  ownerId: string;
  artifactId: ArtifactId;
  title: string;
  datasetName: string;
  seed: number;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  summary: string;
  symbols: string[];
  createdAtMs: number;
}

export interface SavedDatasetRecord {
  id: string;
  ownerId: string;
  name: string;
  exchange: string;
  currency: string;
  sourceType: DataSourceType;
  symbolCount: number;
  observationCount: number;
  missingValuesImputed: number;
  symbols: string[];
  csvPayload: string;
  createdAtMs: number;
}

export interface GeneratedReportRecord {
  id: string;
  ownerId: string;
  title: string;
  datasetName: string;
  format: 'pdf' | 'csv' | 'json';
  sharpeRatio: number;
  expectedReturn: number;
  var95Pct: number;
  summary: string;
  createdAtMs: number;
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9).replace(/[^a-zA-Z0-9]/g, '');
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 64);
}

function clampStr(val: string, maxLen: number, fallback = ''): string {
  const clean = (val ?? '').trim();
  if (!clean) return fallback.slice(0, maxLen);
  return clean.slice(0, maxLen);
}

function toMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

export function serializeDatasetToCompactCsv(dataset: MarketDataset): string {
  const header = ['Date', ...dataset.securities.slice(0, 20).map((s) => s.symbol)].join(',');
  const rows = [header];
  const dates = dataset.dates;
  const secs = dataset.securities.slice(0, 20);
  for (let i = 0; i < dates.length; i++) {
    const vals = secs.map((s) => {
      const bar = s.bars[i];
      return bar && Number.isFinite(bar.close) ? bar.close.toFixed(4) : '';
    });
    rows.push(`${dates[i]},${vals.join(',')}`);
  }
  return rows.join('\n').slice(0, 380000);
}

export async function fetchOrCreateUserProfile(user: User): Promise<UserProfileRecord> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid: String(d.uid ?? user.uid),
        displayName: String(d.displayName ?? user.displayName ?? 'Quantitative Researcher'),
        institution: String(d.institution ?? ''),
        role: (d.role as UserRole) ?? 'researcher',
        preferredMode: (d.preferredMode as InteractionTier) ?? 'explore',
        defaultCapital: Number(d.defaultCapital ?? 10_000_000),
      };
    }

    const initial: UserProfileRecord = {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Researcher', 80, 'Researcher'),
      institution: 'Independent Research',
      role: 'researcher',
      preferredMode: 'explore',
      defaultCapital: 10_000_000,
    };

    if (user.emailVerified) {
      await setDoc(ref, {
        ...initial,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateUserProfile(
  user: User,
  updates: Pick<UserProfileRecord, 'displayName' | 'institution' | 'role' | 'preferredMode' | 'defaultCapital'>
): Promise<UserProfileRecord> {
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before updating your saved cloud profile.');
  }
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeData = {
    displayName: clampStr(updates.displayName, 80, 'Researcher'),
    institution: clampStr(updates.institution, 120, ''),
    role: updates.role,
    preferredMode: updates.preferredMode,
    defaultCapital: Math.min(100_000_000_000, Math.max(1000, Number(updates.defaultCapital) || 10_000_000)),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        ...safeData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...safeData,
        updatedAt: serverTimestamp(),
      });
    }
    return { uid: user.uid, ...safeData };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listUserPortfolios(uid: string): Promise<SavedPortfolioRecord[]> {
  try {
    const q = query(collection(db, 'portfolios'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? 'Saved Portfolio'),
          exchange: String(data.exchange ?? 'PSX'),
          sourceLabel: String(data.sourceLabel ?? ''),
          symbols: Array.isArray(data.symbols) ? data.symbols.map(String) : [],
          weights: Array.isArray(data.weights) ? data.weights.map(Number) : [],
          expectedReturn: Number(data.expectedReturn ?? 0),
          volatility: Number(data.volatility ?? 0),
          sharpeRatio: Number(data.sharpeRatio ?? 0),
          capital: Number(data.capital ?? 0),
          notes: String(data.notes ?? ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'portfolios');
  }
}

export async function saveUserPortfolio(
  user: User,
  payload: Omit<SavedPortfolioRecord, 'id' | 'ownerId' | 'createdAtMs'>
): Promise<SavedPortfolioRecord> {
  if (!user.emailVerified) {
    throw new Error('Verify your email (or sign in with Google) to save portfolios to Firestore.');
  }
  const id = makeSafeId('pf');
  const symbols = payload.symbols.slice(0, 20).map((s) => clampStr(s, 20, 'ASSET'));
  const weights = payload.weights.slice(0, symbols.length).map((w) => Number(w) || 0);
  if (symbols.length < 2 || weights.length !== symbols.length) {
    throw new Error('Portfolio must contain at least 2 symbols with matching weights.');
  }

  const docBody = {
    id,
    ownerId: user.uid,
    name: clampStr(payload.name, 100, 'QUANTIX Optimal Portfolio'),
    exchange: clampStr(payload.exchange, 40, 'PSX'),
    sourceLabel: clampStr(payload.sourceLabel, 100, 'Sample Demonstration Data'),
    symbols,
    weights,
    expectedReturn: Number(payload.expectedReturn) || 0,
    volatility: Number(payload.volatility) || 0,
    sharpeRatio: Number(payload.sharpeRatio) || 0,
    capital: Math.max(1000, Number(payload.capital) || 10_000_000),
    notes: clampStr(payload.notes, 400, ''),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'portfolios', id), docBody);
    return {
      ...docBody,
      createdAtMs: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `portfolios/${id}`);
  }
}

export async function deleteUserPortfolio(portfolioId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'portfolios', portfolioId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `portfolios/${portfolioId}`);
  }
}

export async function listUserExperiments(uid: string): Promise<AnalysisExperimentRecord[]> {
  try {
    const q = query(collection(db, 'experiments'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          artifactId: (data.artifactId as ArtifactId) ?? 'decision',
          title: String(data.title ?? 'Experiment'),
          datasetName: String(data.datasetName ?? ''),
          seed: Number(data.seed ?? 2026),
          primaryMetricLabel: String(data.primaryMetricLabel ?? 'Metric'),
          primaryMetricValue: String(data.primaryMetricValue ?? ''),
          summary: String(data.summary ?? ''),
          symbols: Array.isArray(data.symbols) ? data.symbols.map(String) : [],
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'experiments');
  }
}

export async function saveUserExperiment(
  user: User,
  payload: Omit<AnalysisExperimentRecord, 'id' | 'ownerId' | 'createdAtMs'>
): Promise<AnalysisExperimentRecord> {
  if (!user.emailVerified) {
    throw new Error('Verify your email (or sign in with Google) to save reproducible experiments.');
  }
  const id = makeSafeId('exp');
  const docBody = {
    id,
    ownerId: user.uid,
    artifactId: payload.artifactId,
    title: clampStr(payload.title, 120, 'Quantitative Experiment'),
    datasetName: clampStr(payload.datasetName, 120, 'PSX Universe'),
    seed: Number(payload.seed) || 2026,
    primaryMetricLabel: clampStr(payload.primaryMetricLabel, 60, 'Metric'),
    primaryMetricValue: clampStr(payload.primaryMetricValue, 60, '0.00'),
    summary: clampStr(payload.summary, 600, 'Reproducible experiment recorded.'),
    symbols: payload.symbols.slice(0, 20).map((s) => clampStr(s, 20, 'SYM')),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'experiments', id), docBody);
    return { ...docBody, createdAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `experiments/${id}`);
  }
}

export async function deleteUserExperiment(experimentId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'experiments', experimentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `experiments/${experimentId}`);
  }
}

export async function listUserDatasets(uid: string): Promise<SavedDatasetRecord[]> {
  try {
    const q = query(collection(db, 'datasets'), where('ownerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          name: String(data.name ?? 'Dataset'),
          exchange: String(data.exchange ?? 'Custom'),
          currency: String(data.currency ?? 'PKR'),
          sourceType: (data.sourceType as DataSourceType) ?? 'uploaded_user_data',
          symbolCount: Number(data.symbolCount ?? 0),
          observationCount: Number(data.observationCount ?? 0),
          missingValuesImputed: Number(data.missingValuesImputed ?? 0),
          symbols: Array.isArray(data.symbols) ? data.symbols.map(String) : [],
          csvPayload: String(data.csvPayload ?? ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'datasets');
  }
}

export async function saveUserDataset(
  user: User,
  dataset: MarketDataset
): Promise<SavedDatasetRecord> {
  if (!user.emailVerified) {
    throw new Error('Verify your email (or sign in with Google) to save datasets to Firestore.');
  }
  const id = makeSafeId('ds');
  const csvPayload = serializeDatasetToCompactCsv(dataset);
  const symbols = dataset.securities.slice(0, 25).map((s) => clampStr(s.symbol, 20, 'ASSET'));
  const docBody = {
    id,
    ownerId: user.uid,
    name: clampStr(dataset.name, 120, 'Uploaded Market Dataset'),
    exchange: clampStr(dataset.exchange, 60, 'Custom'),
    currency: clampStr(dataset.currency, 12, 'PKR'),
    sourceType: dataset.sourceType,
    symbolCount: symbols.length,
    observationCount: dataset.dates.length,
    missingValuesImputed: Math.max(0, dataset.missingValuesImputed),
    symbols,
    csvPayload,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'datasets', id), docBody);
    return { ...docBody, createdAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `datasets/${id}`);
  }
}

export async function deleteUserDataset(datasetId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'datasets', datasetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `datasets/${datasetId}`);
  }
}

export async function listUserReports(uid: string): Promise<GeneratedReportRecord[]> {
  try {
    const q = query(collection(db, 'reports'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? 'Research Report'),
          datasetName: String(data.datasetName ?? ''),
          format: (data.format as 'pdf' | 'csv' | 'json') ?? 'pdf',
          sharpeRatio: Number(data.sharpeRatio ?? 0),
          expectedReturn: Number(data.expectedReturn ?? 0),
          var95Pct: Number(data.var95Pct ?? 0),
          summary: String(data.summary ?? ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function saveUserReportRecord(
  user: User,
  payload: Omit<GeneratedReportRecord, 'id' | 'ownerId' | 'createdAtMs'>
): Promise<GeneratedReportRecord> {
  if (!user.emailVerified) {
    throw new Error('Verify your email (or sign in with Google) to archive reports in Firestore.');
  }
  const id = makeSafeId('rep');
  const docBody = {
    id,
    ownerId: user.uid,
    title: clampStr(payload.title, 120, 'QUANTIX Research Report'),
    datasetName: clampStr(payload.datasetName, 120, 'PSX Universe'),
    format: payload.format,
    sharpeRatio: Number(payload.sharpeRatio) || 0,
    expectedReturn: Number(payload.expectedReturn) || 0,
    var95Pct: Number(payload.var95Pct) || 0,
    summary: clampStr(payload.summary, 600, 'Generated analytical report.'),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'reports', id), docBody);
    return { ...docBody, createdAtMs: Date.now() };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function deleteUserReportRecord(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reports/${reportId}`);
  }
}
