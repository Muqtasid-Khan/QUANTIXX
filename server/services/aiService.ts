import { Router, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from '@google/genai';
import { resolveOptionalFirebaseAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import {
  AUTHENTICATED_SYSTEM_INSTRUCTION,
  GUEST_SYSTEM_INSTRUCTION,
  answerFromServerVerifiedKnowledgeBase,
  getGuestFallbackReply,
  tryAuthenticatedFastReply,
  tryGuestModeReply,
  tryServerVerifiedKnowledgeAnswer,
  type ServerConversationTurn,
} from './quantixServerKnowledge.ts';
import type { GroundedQuantContext } from '../../src/services/quantixKnowledge.ts';

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

let cachedGeminiClient: GoogleGenAI | null = null;
let cachedGeminiKey = '';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (cachedGeminiClient && cachedGeminiKey === apiKey) {
    return cachedGeminiClient;
  }
  cachedGeminiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedGeminiKey = apiKey;
  return cachedGeminiClient;
}

interface IncomingHistoryItem {
  role?: unknown;
  text?: unknown;
}

/**
 * Ensures history strictly alternates user -> model and ends on model so Gemini
 * never receives invalid consecutive user messages if a previous turn errored.
 */
function sanitizeHistory(history: unknown): ServerConversationTurn[] {
  if (!Array.isArray(history)) return [];
  const valid = (history as IncomingHistoryItem[])
    .filter(
      (m): m is ServerConversationTurn =>
        (m?.role === 'user' || m?.role === 'assistant') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-6)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 900),
    }));

  const alternating: ServerConversationTurn[] = [];
  for (const item of valid) {
    const prev = alternating[alternating.length - 1];
    if (!prev) {
      if (item.role === 'user') alternating.push(item);
      continue;
    }
    if (prev.role !== item.role) {
      alternating.push(item);
    } else {
      alternating[alternating.length - 1] = item;
    }
  }
  if (alternating.length > 0 && alternating[alternating.length - 1].role === 'user') {
    alternating.pop();
  }
  return alternating.slice(-4);
}

function questionNeedsWorkspaceContext(question: string): boolean {
  const q = question.toLowerCase();
  return /\b(current|active|my|our|these|this|exact|selected|weights|sharpe|var|cvar|drawdown|median|terminal|probability|portfolio|simulation|benchmark|score|result|workspace|dataset)\b/.test(
    q
  );
}

function buildAuthenticatedGeminiContents(
  question: string,
  context: unknown,
  responseDepth: unknown,
  history: ServerConversationTurn[]
) {
  const depth = responseDepth === 'deep' ? 'deep' : 'concise';
  const lengthInstruction =
    depth === 'concise'
      ? 'MODE: Concise (1-3 sentences for simple questions; concise items for technical lists).'
      : 'MODE: Detailed technical explanation (~130-220 words) unless the user asked a short greeting or identity question.';

  const priorTurns = history.map((m) => ({
    role: m.role === 'assistant' ? ('model' as const) : ('user' as const),
    parts: [{ text: m.text }],
  }));

  const includeWorkspace =
    questionNeedsWorkspaceContext(question) && context && typeof context === 'object' && !Array.isArray(context);
  const workspaceSnippet = includeWorkspace
    ? `\n\nWorkspace Context JSON:\n${JSON.stringify(context).slice(0, 8000)}`
    : '';

  const currentTurnText = `${lengthInstruction}\nUser: ${question.trim().slice(0, 1000)}${workspaceSnippet}`;

  return [
    ...priorTurns,
    {
      role: 'user' as const,
      parts: [{ text: currentTurnText }],
    },
  ];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function unwrapJsonErrorMessage(raw: string): { code?: number; statusText?: string; message: string } {
  let current = raw.trim();
  let code: number | undefined;
  let statusText: string | undefined;

  for (let depth = 0; depth < 4; depth++) {
    if (!current.startsWith('{')) break;
    try {
      const parsed = JSON.parse(current) as {
        error?: { code?: number; status?: string; message?: string } | string;
        code?: number;
        status?: string;
        message?: string;
      };
      const inner = typeof parsed.error === 'object' && parsed.error !== null ? parsed.error : parsed;
      if (typeof inner.code === 'number') code = inner.code;
      if (typeof inner.status === 'string') statusText = inner.status;
      if (typeof inner.message === 'string' && inner.message.trim()) {
        current = inner.message.trim();
        continue;
      }
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        current = parsed.error.trim();
        continue;
      }
      break;
    } catch {
      break;
    }
  }

  return { code, statusText, message: current };
}

function extractReadableGeminiError(err: unknown): {
  status: number;
  message: string;
  retryable: boolean;
} {
  const errObj = typeof err === 'object' && err !== null ? (err as { status?: unknown; code?: unknown; message?: unknown }) : {};
  const rawMessage = err instanceof Error ? err.message : typeof errObj.message === 'string' ? errObj.message : String(err);
  const unwrapped = unwrapJsonErrorMessage(rawMessage);
  const explicitStatus =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.code === 'number'
      ? errObj.code
      : unwrapped.code;
  const combined = `${explicitStatus ?? ''} ${unwrapped.statusText ?? ''} ${unwrapped.message}`.toLowerCase();

  if (combined.includes('api_key_invalid') || combined.includes('permission_denied') || explicitStatus === 403) {
    return {
      status: 403,
      message: 'AI API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }
  if (combined.includes('resource_exhausted') || combined.includes('quota') || explicitStatus === 429) {
    return {
      status: 429,
      message: 'AI service rate limit reached. Please wait a few seconds and try again.',
      retryable: true,
    };
  }
  if (
    explicitStatus === 503 ||
    explicitStatus === 504 ||
    explicitStatus === 502 ||
    explicitStatus === 500 ||
    combined.includes('unavailable') ||
    combined.includes('high demand') ||
    combined.includes('overloaded') ||
    combined.includes('econnreset') ||
    combined.includes('etimedout')
  ) {
    return {
      status: explicitStatus && explicitStatus >= 500 && explicitStatus < 600 ? explicitStatus : 503,
      message: 'The AI model is temporarily experiencing high demand. Please try again in a moment.',
      retryable: true,
    };
  }
  return {
    status: explicitStatus && explicitStatus >= 400 && explicitStatus < 600 ? explicitStatus : 500,
    message: unwrapped.message || 'Unable to generate an AI response right now. Please try again.',
    retryable: false,
  };
}

function buildModelConfig(model: string, systemInstruction: string) {
  if (model === PRIMARY_GEMINI_MODEL) {
    return {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    };
  }
  return { systemInstruction };
}

async function openGeminiStreamWithRetry(
  ai: GoogleGenAI,
  contents: ReturnType<typeof buildAuthenticatedGeminiContents>,
  systemInstruction: string,
  signal: { aborted: boolean }
): Promise<{
  iterator: AsyncIterator<GenerateContentResponse>;
  firstChunk: GenerateContentResponse | null;
  model: string;
}> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_GEMINI_MODEL, delayMs: 0 },
    { model: PRIMARY_GEMINI_MODEL, delayMs: 450 },
    { model: FALLBACK_GEMINI_MODEL, delayMs: 600 },
  ];

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    if (signal.aborted) {
      throw new Error('Request cancelled.');
    }
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
      if (signal.aborted) throw new Error('Request cancelled.');
    }
    try {
      const stream = await ai.models.generateContentStream({
        model: attempt.model,
        contents,
        config: buildModelConfig(attempt.model, systemInstruction),
      });
      const iterator = stream[Symbol.asyncIterator]();
      const first = await iterator.next();
      return {
        iterator,
        firstChunk: first.done ? null : first.value,
        model: attempt.model,
      };
    } catch (err) {
      lastErr = err;
      const info = extractReadableGeminiError(err);
      if (!info.retryable) throw err;
    }
  }
  throw lastErr;
}

async function generateGeminiContentWithRetry(
  ai: GoogleGenAI,
  contents: ReturnType<typeof buildAuthenticatedGeminiContents>,
  systemInstruction: string
): Promise<GenerateContentResponse> {
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_GEMINI_MODEL, delayMs: 0 },
    { model: PRIMARY_GEMINI_MODEL, delayMs: 450 },
    { model: FALLBACK_GEMINI_MODEL, delayMs: 600 },
  ];

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      return await ai.models.generateContent({
        model: attempt.model,
        contents,
        config: buildModelConfig(attempt.model, systemInstruction),
      });
    } catch (err) {
      lastErr = err;
      const info = extractReadableGeminiError(err);
      if (!info.retryable) throw err;
    }
  }
  throw lastErr;
}

function writeSseSingleReply(
  res: Response,
  text: string,
  startedAt: number,
  meta: { accessLevel: 'guest' | 'authenticated'; sourceLabel: string; fastPath: boolean }
) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  const firstTokenMs = Number((performance.now() - startedAt).toFixed(1));
  res.write(`data: ${JSON.stringify({ type: 'delta', text, firstTokenMs })}\n\n`);
  res.write(
    `data: ${JSON.stringify({
      type: 'done',
      fullText: text,
      accessLevel: meta.accessLevel,
      sourceLabel: meta.sourceLabel,
      timings: { firstTokenMs, backendTotalMs: firstTokenMs, fastPath: meta.fastPath },
    })}\n\n`
  );
  res.end();
}

export const aiRouter = Router();

aiRouter.post('/interpret/stream', resolveOptionalFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const startedAt = performance.now();
  const signal = { aborted: false };
  req.on('close', () => {
    signal.aborted = true;
  });

  try {
    const { question, context, responseDepth, history } = req.body ?? {};
    if (typeof question !== 'string' || question.trim().length === 0) {
      res.status(400).json({ error: 'A valid analytical question string is required.' });
      return;
    }

    // Strictly server-derived authorization from verified Firebase ID token only
    const isAuthenticated = Boolean(req.authUser?.uid);

    // =========================================================================
    // GUEST MODE (Unauthenticated): zero restricted knowledge, zero workspace context
    // =========================================================================
    if (!isAuthenticated) {
      const fastGuestReply = tryGuestModeReply(question);
      if (fastGuestReply) {
        writeSseSingleReply(res, fastGuestReply, startedAt, {
          accessLevel: 'guest',
          sourceLabel: 'Guest Mode · QUANTIX Intro',
          fastPath: true,
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        writeSseSingleReply(res, getGuestFallbackReply(question), startedAt, {
          accessLevel: 'guest',
          sourceLabel: 'Guest Mode · QUANTIX Intro',
          fastPath: true,
        });
        return;
      }

      // Never forward client history or workspace context in Guest Mode
      const guestContents = [
        {
          role: 'user' as const,
          parts: [{ text: `Visitor question: ${question.trim().slice(0, 600)}` }],
        },
      ];

      const { iterator, firstChunk } = await openGeminiStreamWithRetry(
        ai,
        guestContents,
        GUEST_SYSTEM_INSTRUCTION,
        signal
      );

      if (signal.aborted) return;

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let fullText = '';
      let firstTokenMs: number | null = null;

      const emitChunk = (chunk: GenerateContentResponse | null) => {
        if (!chunk || signal.aborted) return;
        const delta = chunk.text ?? '';
        if (!delta) return;
        if (firstTokenMs === null) {
          firstTokenMs = Number((performance.now() - startedAt).toFixed(1));
        }
        fullText += delta;
        res.write(`data: ${JSON.stringify({ type: 'delta', text: delta, firstTokenMs })}\n\n`);
      };

      emitChunk(firstChunk);
      while (!signal.aborted) {
        const next = await iterator.next();
        if (next.done) break;
        emitChunk(next.value);
      }

      if (!signal.aborted) {
        const backendTotalMs = Number((performance.now() - startedAt).toFixed(1));
        const trimmed = fullText.trim() || getGuestFallbackReply(question);
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            fullText: trimmed,
            accessLevel: 'guest',
            sourceLabel: 'Guest Mode · Gemini AI',
            timings: {
              firstTokenMs: firstTokenMs ?? backendTotalMs,
              backendTotalMs,
              fastPath: false,
            },
          })}\n\n`
        );
        res.end();
      }
      return;
    }

    // =========================================================================
    // AUTHENTICATED MODE: Full QUANTIX knowledge base & workspace context
    // =========================================================================
    const fastAuthReply = tryAuthenticatedFastReply(question);
    if (fastAuthReply) {
      writeSseSingleReply(res, fastAuthReply, startedAt, {
        accessLevel: 'authenticated',
        sourceLabel: 'Verified QUANTIX Knowledge',
        fastPath: true,
      });
      return;
    }

    const safeHistory = sanitizeHistory(history);
    const safeContext =
      context && typeof context === 'object' && !Array.isArray(context)
        ? (context as Partial<GroundedQuantContext>)
        : undefined;
    const depth = responseDepth === 'deep' ? 'deep' : 'concise';

    const ai = getGeminiClient();
    if (!ai) {
      const verifiedReply = answerFromServerVerifiedKnowledgeBase(question, safeContext, depth, safeHistory);
      writeSseSingleReply(res, verifiedReply, startedAt, {
        accessLevel: 'authenticated',
        sourceLabel: 'Verified QUANTIX Knowledge',
        fastPath: true,
      });
      return;
    }

    const contents = buildAuthenticatedGeminiContents(question, safeContext, depth, safeHistory);
    let streamResult: Awaited<ReturnType<typeof openGeminiStreamWithRetry>>;
    try {
      streamResult = await openGeminiStreamWithRetry(
        ai,
        contents,
        AUTHENTICATED_SYSTEM_INSTRUCTION,
        signal
      );
    } catch (geminiErr) {
      const info = extractReadableGeminiError(geminiErr);
      if (info.retryable && !signal.aborted) {
        const verifiedDomainReply = tryServerVerifiedKnowledgeAnswer(
          question,
          safeContext,
          depth,
          safeHistory
        );
        if (verifiedDomainReply) {
          writeSseSingleReply(res, verifiedDomainReply, startedAt, {
            accessLevel: 'authenticated',
            sourceLabel: 'Verified QUANTIX Knowledge',
            fastPath: false,
          });
          return;
        }
      }
      throw geminiErr;
    }

    const { iterator, firstChunk } = streamResult;

    if (signal.aborted) return;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let fullText = '';
    let firstTokenMs: number | null = null;

    const emitChunk = (chunk: GenerateContentResponse | null) => {
      if (!chunk || signal.aborted) return;
      const delta = chunk.text ?? '';
      if (!delta) return;
      if (firstTokenMs === null) {
        firstTokenMs = Number((performance.now() - startedAt).toFixed(1));
      }
      fullText += delta;
      res.write(`data: ${JSON.stringify({ type: 'delta', text: delta, firstTokenMs })}\n\n`);
    };

    emitChunk(firstChunk);
    while (!signal.aborted) {
      const next = await iterator.next();
      if (next.done) break;
      emitChunk(next.value);
    }

    if (!signal.aborted) {
      const backendTotalMs = Number((performance.now() - startedAt).toFixed(1));
      const trimmed = fullText.trim();
      if (!trimmed) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'The AI model returned an empty response. Please try asking again.' })}\n\n`);
      } else {
        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            fullText: trimmed,
            accessLevel: 'authenticated',
            sourceLabel: 'Gemini AI · Full Access',
            timings: {
              firstTokenMs: firstTokenMs ?? backendTotalMs,
              backendTotalMs,
              fastPath: false,
            },
          })}\n\n`
        );
      }
      res.end();
    }
  } catch (err: unknown) {
    if (signal.aborted) return;
    const { status, message } = extractReadableGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.write(`data: ${JSON.stringify({ type: 'error', error: message })}\n\n`);
      res.end();
    }
  }
});

aiRouter.post('/interpret', resolveOptionalFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
  const startedAt = performance.now();
  try {
    const { question, context, responseDepth, history } = req.body ?? {};
    if (typeof question !== 'string' || question.trim().length === 0) {
      res.status(400).json({ error: 'A valid analytical question string is required.' });
      return;
    }

    const isAuthenticated = Boolean(req.authUser?.uid);

    if (!isAuthenticated) {
      const fastGuest = tryGuestModeReply(question);
      if (fastGuest) {
        res.json({
          interpretation: fastGuest,
          accessLevel: 'guest',
          sourceLabel: 'Guest Mode · QUANTIX Intro',
          timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: true },
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.json({
          interpretation: getGuestFallbackReply(question),
          accessLevel: 'guest',
          sourceLabel: 'Guest Mode · QUANTIX Intro',
          timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: true },
        });
        return;
      }

      const response = await generateGeminiContentWithRetry(
        ai,
        [
          {
            role: 'user',
            parts: [{ text: `Visitor question: ${question.trim().slice(0, 600)}` }],
          },
        ],
        GUEST_SYSTEM_INSTRUCTION
      );

      const text = response.text?.trim() || getGuestFallbackReply(question);
      res.json({
        interpretation: text,
        accessLevel: 'guest',
        sourceLabel: 'Guest Mode · Gemini AI',
        timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: false },
      });
      return;
    }

    const fastAuth = tryAuthenticatedFastReply(question);
    if (fastAuth) {
      res.json({
        interpretation: fastAuth,
        accessLevel: 'authenticated',
        sourceLabel: 'Verified QUANTIX Knowledge',
        timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: true },
      });
      return;
    }

    const safeHistory = sanitizeHistory(history);
    const safeContext =
      context && typeof context === 'object' && !Array.isArray(context)
        ? (context as Partial<GroundedQuantContext>)
        : undefined;
    const depth = responseDepth === 'deep' ? 'deep' : 'concise';

    const ai = getGeminiClient();
    if (!ai) {
      const verifiedReply = answerFromServerVerifiedKnowledgeBase(question, safeContext, depth, safeHistory);
      res.json({
        interpretation: verifiedReply,
        accessLevel: 'authenticated',
        sourceLabel: 'Verified QUANTIX Knowledge',
        timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: true },
      });
      return;
    }

    const contents = buildAuthenticatedGeminiContents(question, safeContext, depth, safeHistory);
    let response: GenerateContentResponse;
    try {
      response = await generateGeminiContentWithRetry(ai, contents, AUTHENTICATED_SYSTEM_INSTRUCTION);
    } catch (geminiErr) {
      const info = extractReadableGeminiError(geminiErr);
      if (info.retryable) {
        const verifiedDomainReply = tryServerVerifiedKnowledgeAnswer(
          question,
          safeContext,
          depth,
          safeHistory
        );
        if (verifiedDomainReply) {
          res.json({
            interpretation: verifiedDomainReply,
            accessLevel: 'authenticated',
            sourceLabel: 'Verified QUANTIX Knowledge',
            timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: false },
          });
          return;
        }
      }
      throw geminiErr;
    }

    const text = response.text?.trim();
    if (!text) {
      res.status(502).json({ error: 'The AI model returned an empty response. Please try asking again.' });
      return;
    }

    res.json({
      interpretation: text,
      accessLevel: 'authenticated',
      sourceLabel: 'Gemini AI · Full Access',
      timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: false },
    });
  } catch (err: unknown) {
    const { status, message } = extractReadableGeminiError(err);
    res.status(status).json({ error: message });
  }
});
