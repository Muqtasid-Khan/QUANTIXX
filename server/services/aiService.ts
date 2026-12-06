import { Router, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { resolveOptionalFirebaseAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import {
  AUTHENTICATED_SYSTEM_INSTRUCTION,
  GUEST_SYSTEM_INSTRUCTION,
  answerFromServerVerifiedKnowledgeBase,
  getGuestFallbackReply,
  tryAuthenticatedFastReply,
  tryGuestModeReply,
  type ServerConversationTurn,
} from './quantixServerKnowledge.ts';
import type { GroundedQuantContext } from '../../src/services/quantixKnowledge.ts';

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

function sanitizeHistory(history: unknown): ServerConversationTurn[] {
  if (!Array.isArray(history)) return [];
  return (history as IncomingHistoryItem[])
    .filter(
      (m): m is ServerConversationTurn =>
        (m?.role === 'user' || m?.role === 'assistant') &&
        typeof m.text === 'string' &&
        m.text.trim().length > 0
    )
    .slice(-4)
    .map((m) => ({
      role: m.role,
      text: m.text.trim().slice(0, 900),
    }));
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
  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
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

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      // Never forward client history or workspace context in Guest Mode
      const guestContents = [
        {
          role: 'user' as const,
          parts: [{ text: `Visitor question: ${question.trim().slice(0, 600)}` }],
        },
      ];

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: guestContents,
        config: {
          systemInstruction: GUEST_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      let fullText = '';
      let firstTokenMs: number | null = null;

      for await (const chunk of stream) {
        if (clientClosed) break;
        const delta = chunk.text ?? '';
        if (!delta) continue;
        if (firstTokenMs === null) {
          firstTokenMs = Number((performance.now() - startedAt).toFixed(1));
        }
        fullText += delta;
        res.write(`data: ${JSON.stringify({ type: 'delta', text: delta, firstTokenMs })}\n\n`);
      }

      if (!clientClosed) {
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

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const contents = buildAuthenticatedGeminiContents(question, safeContext, depth, safeHistory);
    const stream = await ai.models.generateContentStream({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: AUTHENTICATED_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    let fullText = '';
    let firstTokenMs: number | null = null;

    for await (const chunk of stream) {
      if (clientClosed) break;
      const delta = chunk.text ?? '';
      if (!delta) continue;
      if (firstTokenMs === null) {
        firstTokenMs = Number((performance.now() - startedAt).toFixed(1));
      }
      fullText += delta;
      res.write(`data: ${JSON.stringify({ type: 'delta', text: delta, firstTokenMs })}\n\n`);
    }

    if (!clientClosed) {
      const backendTotalMs = Number((performance.now() - startedAt).toFixed(1));
      const trimmed = fullText.trim();
      if (!trimmed) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: 'The AI model returned an empty interpretation.' })}\n\n`);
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
    const message =
      err instanceof Error ? err.message : 'Unexpected server error during streaming interpretation.';
    if (!res.headersSent) {
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(status).json({ error: message });
    } else if (!clientClosed) {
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

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [{ text: `Visitor question: ${question.trim().slice(0, 600)}` }],
          },
        ],
        config: {
          systemInstruction: GUEST_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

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
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: AUTHENTICATED_SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      res.status(502).json({ error: 'The AI model returned an empty interpretation.' });
      return;
    }

    res.json({
      interpretation: text,
      accessLevel: 'authenticated',
      sourceLabel: 'Gemini AI · Full Access',
      timings: { backendTotalMs: Number((performance.now() - startedAt).toFixed(1)), fastPath: false },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error during interpretation.';
    const status =
      message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED')
        ? 429
        : 500;
    res.status(status).json({ error: message });
  }
});
