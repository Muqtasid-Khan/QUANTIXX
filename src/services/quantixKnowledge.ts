import type { IntegratedDecisionResult, MlRunResult } from '../types/quant';

export type QuantixResponseDepth = 'concise' | 'deep';

/**
 * Formats mathematical/markdown prose into natural, clear English suitable for Web Speech TTS.
 */
export function formatTextForSpeech(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[•\-*]\s+/gm, '')
    .replace(/\bR²\b/g, 'R squared')
    .replace(/\bR2\b/g, 'R squared')
    .replace(/\bVaR\b/g, 'Value at Risk')
    .replace(/\bCVaR\b/g, 'Conditional Value at Risk')
    .replace(/\bPSX\b/g, 'Pakistan Stock Exchange')
    .replace(/\bGBM\b/g, 'Geometric Brownian Motion')
    .replace(/\bABM\b/g, 'Arithmetic Brownian Motion')
    .replace(/\bKKT\b/g, 'Karush Kuhn Tucker')
    .replace(/\bCAPM\b/g, 'Capital Asset Pricing Model')
    .replace(/\bGMVP\b/g, 'Global Minimum Variance Portfolio')
    .replace(/\bOLS\b/g, 'Ordinary Least Squares')
    .replace(/\bMLP\b/g, 'Multi-Layer Perceptron')
    .replace(/\bPCA\b/g, 'Principal Component Analysis')
    .replace(/\bSVR\b/g, 'Support Vector Regression')
    .replace(/\bSVC\b/g, 'Support Vector Classification')
    .replace(/\bKNN\b/g, 'K-Nearest Neighbors')
    .replace(/\bQP\b/g, 'quadratic programming')
    .replace(/\bLP\b/g, 'linear programming')
    .replace(/σₚ²|σp²/g, 'portfolio variance')
    .replace(/σ/g, 'sigma ')
    .replace(/μ/g, 'mu ')
    .replace(/τ/g, 'tau ')
    .replace(/β/g, 'beta ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts completed spoken sentences from a streaming text buffer without breaking on
 * decimal numbers (e.g. 18.4%, 0.042) or short numbered list prefixes (e.g. "1. ").
 */
export function extractReadySpeechSentences(
  buffer: string,
  flushAll = false
): { readySentences: string[]; remainder: string } {
  const readySentences: string[] = [];
  let cursor = 0;

  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    const prev = i > 0 ? buffer[i - 1] : '';
    const next = i + 1 < buffer.length ? buffer[i + 1] : '';

    if (ch === '.' && /\d/.test(prev) && /\d/.test(next)) continue;

    const atEnd = i + 1 === buffer.length;
    const followedBySpaceOrQuote = /[\s"')\]]/.test(next);
    if (!followedBySpaceOrQuote && !(flushAll && atEnd)) continue;

    const candidate = buffer.slice(cursor, i + 1).trim();
    if (/(?:^|\s)\d{1,2}\.$/.test(candidate) && !flushAll) continue;
    if (/^\d{1,2}\.$/.test(candidate)) continue;

    if (candidate.length > 0) {
      readySentences.push(candidate);
      cursor = i + 1;
    }
  }

  let remainder = buffer.slice(cursor);
  if (flushAll) {
    const tail = remainder.trim();
    if (tail.length > 0) {
      readySentences.push(tail);
    }
    remainder = '';
  }

  return { readySentences, remainder };
}

/**
 * Splits spoken text into balanced sentence chunks so speechSynthesis plays smoothly
 * with natural pauses between technical explanations and never drops long passages.
 */
export function splitIntoSpeechChunks(spokenText: string): string[] {
  const normalized = spokenText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const { readySentences } = extractReadySpeechSentences(normalized, true);
  const chunks: string[] = [];
  let buffer = '';

  for (const s of readySentences) {
    const piece = s.trim();
    if (!piece) continue;
    if ((buffer + ' ' + piece).trim().length <= 190) {
      buffer = buffer ? `${buffer} ${piece}` : piece;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = piece;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

/**
 * Ultra-fast deterministic intent classifier for greetings, identity, thanks, and farewells.
 * Contains zero restricted project knowledge.
 */
export function tryLightweightConversationalReply(
  question: string,
  isAuthenticated = false
): string | null {
  const q = question.toLowerCase().trim();
  const qClean = q.replace(/[.!?,]+$/g, '').trim();
  if (!qClean) return null;

  if (
    /^(hi|hello|hey|hiya|greetings|good morning|good afternoon|good evening|yo)(\s+(q|there|assistant))?$/.test(
      qClean
    ) ||
    (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(qClean) &&
      qClean.split(/\s+/).length <= 5 &&
      !/\b(quantix|random|forest|portfolio|volatil|stochastic|machine|algorithm|frontier|optimiz|var|gbm|developer|built|who|what)\b/.test(
        qClean
      )) ||
    /^(how are you|how's it going|how are you doing)(\s+q)?$/.test(qClean)
  ) {
    return isAuthenticated
      ? "Hello! I'm Q. How can I help you?"
      : "Hello! I'm Q, your QUANTIX assistant. How can I help you?";
  }

  if (/^(thanks|thank you|thank you very much|many thanks|thx|appreciate it)(\s+q)?$/.test(qClean)) {
    return isAuthenticated
      ? "You're welcome! Happy to help."
      : "You're welcome! Sign up or log in anytime to unlock my full QUANTIX knowledge.";
  }

  if (/^(bye|goodbye|good bye|see you|see you later|take care|farewell)(\s+q)?$/.test(qClean)) {
    return 'Goodbye! Have a great day.';
  }

  if (
    /^(who are you|what are you|what is your name|whats your name|what's your name|introduce yourself|tell me about yourself)$/.test(
      qClean
    ) ||
    (q.includes('who are you') && !q.includes('quantix'))
  ) {
    return "I'm Q, the AI assistant built into QUANTIX.";
  }

  return null;
}

/**
 * Strictly public-only offline fallback for Guest Mode if the backend request is unreachable.
 * Contains zero restricted architecture, algorithm, or mathematical knowledge.
 */
export function answerGuestPublicFallback(question: string): string {
  const qClean = question.toLowerCase().trim().replace(/[.!?,]+$/g, '').trim();
  const light = tryLightweightConversationalReply(question, false);
  if (light) return light;

  if (/\b(what can you do|how can you help|what do you do|your capabilities)\b/.test(qClean)) {
    return 'I can introduce you to QUANTIX. Sign in to unlock my complete knowledge of its analytical modules and financial models.';
  }

  if (
    /^(what is quantix|tell me about quantix|explain quantix|introduce quantix|what does quantix do)(\s+briefly)?$/.test(
      qClean
    )
  ) {
    return 'QUANTIX is a quantitative finance and investment intelligence platform. Sign up and log in to explore its complete capabilities with me.';
  }

  const isExplain = /^(explain|describe|how does|how do|show|walk me through)\b/.test(qClean);
  return isExplain
    ? "I'd be happy to explain that. Please sign in to access my full QUANTIX knowledge."
    : "That's part of my advanced QUANTIX knowledge. Please sign up and log in to explore the complete details.";
}

export interface GroundedQuantContext {
  dataset: { name: string; sourceLabel: string; symbols: string[] };
  optimization: {
    objective: string;
    solver: string;
    weightsPct: { symbol: string; weightPct: number }[];
    expectedReturnPct: number;
    volatilityPct: number;
    sharpeRatio: number;
    equalWeightSharpe: number;
    diversificationRatio: number;
    kktStationarityResidual: number;
  };
  risk: {
    historicalVar95Pct: number;
    historicalCvar95Pct: number;
    parametricVar95Pct: number;
    historicalVar99Pct: number;
    maxDrawdownPct: number;
    portfolioBeta: number;
  };
  stochastic: {
    horizonYears: number;
    numPaths: number;
    seed: number;
    initialCapital: number;
    medianTerminal: number;
    meanTerminal: number;
    probProfitPct: number;
    itoConvexityDragPct: number;
  };
  machineLearning: {
    targetSymbol: string;
    task: string;
    bestModel?: string;
    bestOosR2?: number;
    bestOosRmse?: number;
    bestRocAuc?: number;
    baselineModel?: string;
    baselineRmse?: number;
    baselineRocAuc?: number;
    beatsBaseline: boolean;
    overfittingGap?: number;
    topFeatures?: { feature: string; importance: number }[];
  };
}

export interface ConversationHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export function buildGroundedQuantContext(
  integrated: IntegratedDecisionResult,
  mlRun: MlRunResult
): GroundedQuantContext {
  const bestMl = mlRun.models.find((m) => m.modelId === mlRun.bestModelId);
  const baselineMl = mlRun.models.find((m) => m.isBaseline);

  return {
    dataset: {
      name: integrated.datasetName,
      sourceLabel: integrated.sourceLabel,
      symbols: integrated.selectedSymbols,
    },
    optimization: {
      objective: integrated.optimization.config.objective,
      solver: integrated.optimization.kkt.solverMethod,
      weightsPct: integrated.selectedSymbols.map((s, i) => ({
        symbol: s,
        weightPct: Number((integrated.optimization.weights[i] * 100).toFixed(2)),
      })),
      expectedReturnPct: Number((integrated.portfolio.expectedReturn * 100).toFixed(2)),
      volatilityPct: Number((integrated.portfolio.volatility * 100).toFixed(2)),
      sharpeRatio: Number(integrated.portfolio.sharpeRatio.toFixed(3)),
      equalWeightSharpe: Number(integrated.optimization.equalWeightMetrics.sharpeRatio.toFixed(3)),
      diversificationRatio: Number(integrated.portfolio.diversificationRatio.toFixed(3)),
      kktStationarityResidual: integrated.optimization.kkt.stationarityResidual,
    },
    risk: {
      historicalVar95Pct: Number((integrated.var95.historicalVarPct * 100).toFixed(2)),
      historicalCvar95Pct: Number((integrated.var95.historicalCvarPct * 100).toFixed(2)),
      parametricVar95Pct: Number((integrated.var95.parametricVarPct * 100).toFixed(2)),
      historicalVar99Pct: Number((integrated.var99.historicalVarPct * 100).toFixed(2)),
      maxDrawdownPct: Number((integrated.portfolio.maxDrawdown * 100).toFixed(2)),
      portfolioBeta: Number(integrated.portfolio.portfolioBeta.toFixed(3)),
    },
    stochastic: {
      horizonYears: integrated.stochastic.config.horizonYears,
      numPaths: integrated.stochastic.config.numPaths,
      seed: integrated.stochastic.config.seed,
      initialCapital: integrated.stochastic.config.s0,
      medianTerminal: Number(integrated.stochastic.summaryStats.medianTerminal.toFixed(0)),
      meanTerminal: Number(integrated.stochastic.summaryStats.meanTerminal.toFixed(0)),
      probProfitPct: Number((integrated.stochastic.summaryStats.probProfit * 100).toFixed(1)),
      itoConvexityDragPct: Number((integrated.stochastic.summaryStats.itoConvexityDragAnnual * 100).toFixed(2)),
    },
    machineLearning: {
      targetSymbol: mlRun.config.targetSymbol,
      task: mlRun.config.task,
      bestModel: bestMl?.modelName,
      bestOosR2: bestMl?.r2Oos,
      bestOosRmse: bestMl?.rmse,
      bestRocAuc: bestMl?.rocAuc,
      baselineModel: baselineMl?.modelName,
      baselineRmse: baselineMl?.rmse,
      baselineRocAuc: baselineMl?.rocAuc,
      beatsBaseline: mlRun.beatsBaseline,
      overfittingGap: bestMl?.overfittingGap,
      topFeatures: bestMl?.featureImportances.slice(0, 4),
    },
  };
}
