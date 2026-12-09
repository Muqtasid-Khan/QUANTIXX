import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Loader2,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  answerGuestPublicFallback,
  buildGroundedQuantContext,
  extractReadySpeechSentences,
  formatTextForSpeech,
  splitIntoSpeechChunks,
  tryLightweightConversationalReply,
  type ConversationHistoryTurn,
  type QuantixResponseDepth,
} from '../../services/quantixKnowledge';
import type { IntegratedDecisionResult, MlRunResult } from '../../types/quant';
import { QuantixRobotAvatar, type RobotState } from './QuantixRobotAvatar';

export interface QPerformanceMetrics {
  question: string;
  mode: 'fast-path' | 'stream' | 'fallback-json' | 'guest-offline';
  sttCompletionMs: number | null;
  backendRequestMs: number | null;
  timeToFirstTokenMs: number | null;
  timeToFirstAudioMs: number | null;
  totalCompletionMs: number;
  recordedAt: string;
}

interface AiInterpreterDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onOpenAuth?: (mode: 'login' | 'signup') => void;
  integrated: IntegratedDecisionResult;
  mlRun: MlRunResult;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant' | 'error' | 'notice';
  text: string;
  authEpoch: number;
  sourceLabel?: string;
  failedQuestion?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const GUEST_PROMPTS = [
  'Hi.',
  'What is QUANTIX?',
  'What can you do?',
  'Which machine learning algorithms are used in QUANTIX?',
  'Explain stochastic calculus.',
];

const CLASSROOM_PROMPTS = [
  'What is QUANTIX?',
  'Which machine learning algorithms are used in this project?',
  'Explain the purpose of Random Forest.',
  'How does the portfolio optimization engine work?',
  'What is the efficient frontier?',
  'How does QUANTIX calculate volatility?',
  'Explain the role of stochastic calculus.',
  'What is Geometric Brownian Motion?',
  'How does QUANTIX integrate its four mathematical disciplines?',
  'Can QUANTIX guarantee investment returns?',
  'Why did the optimization engine select these exact portfolio weights?',
];

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function rankEnglishVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  const lang = v.lang.toLowerCase();
  let score = 0;
  if (lang.startsWith('en-us') || lang.startsWith('en-gb')) score += 40;
  else if (lang.startsWith('en')) score += 20;
  if (name.includes('natural') || name.includes('neural') || name.includes('google')) score += 30;
  if (name.includes('samantha') || name.includes('daniel') || name.includes('aria') || name.includes('guy')) score += 20;
  if (v.default) score += 5;
  return score;
}

function formatReadableError(raw: string): string {
  let current = raw.trim();
  let code: number | undefined;

  for (let depth = 0; depth < 4; depth++) {
    if (!current.startsWith('{')) break;
    try {
      const parsed = JSON.parse(current) as {
        error?: { code?: number; message?: string } | string;
        code?: number;
        message?: string;
      };
      const inner = typeof parsed.error === 'object' && parsed.error !== null ? parsed.error : parsed;
      if (typeof inner.code === 'number') code = inner.code;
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

  const lower = current.toLowerCase();
  if (code === 503 || lower.includes('high demand') || lower.includes('unavailable') || lower.includes('overloaded')) {
    return 'The AI model is temporarily experiencing high demand. Please try again in a moment.';
  }
  if (code === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'AI service rate limit reached. Please wait a few seconds and try again.';
  }
  if (code === 403 || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return 'AI API authentication failed. Please verify the configured API key.';
  }
  return current || 'Unable to generate an AI response right now. Please try again.';
}

const STATE_TEXT: Record<RobotState, string> = {
  idle: 'Ready',
  listening: 'Listening',
  thinking: 'Analyzing',
  speaking: 'Speaking',
  success: 'Answered',
  error: 'Attention',
};

export const AiInterpreterDrawer: React.FC<AiInterpreterDrawerProps> = ({
  open,
  onOpen,
  onClose,
  onOpenAuth,
  integrated,
  mlRun,
}) => {
  const { user, getIdToken, signInWithGoogle, logout } = useAuth();
  const isAuthenticated = Boolean(user);

  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [robotState, setRobotState] = useState<RobotState>('idle');
  const [responseDepth, setResponseDepth] = useState<QuantixResponseDepth>('concise');

  // Voice Input (STT)
  const [sttSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [micStatusNote, setMicStatusNote] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');

  // Voice Output (TTS)
  const [ttsSupported] = useState<boolean>(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>('');
  const [speechRate, setSpeechRate] = useState<number>(0.98);
  const [speechVolume, setSpeechVolume] = useState<number>(0.95);
  const [muted, setMuted] = useState<boolean>(false);
  const [showAudioSettings, setShowAudioSettings] = useState<boolean>(false);
  const [subtitleText, setSubtitleText] = useState<string>('');
  const [lastSpokenText, setLastSpokenText] = useState<string>('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const speechSessionRef = useRef<number>(0);
  const speechQueueRef = useRef<string[]>([]);
  const speechActiveRef = useRef<boolean>(false);
  const speechDoneReceivingRef = useRef<boolean>(true);
  const firstAudioCallbackRef = useRef<(() => void) | null>(null);
  const successTimerRef = useRef<number | null>(null);
  const msgIdRef = useRef<number>(1);
  const authEpochRef = useRef<number>(0);
  const prevUidRef = useRef<string | null>(user?.uid ?? null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const perfLogRef = useRef<QPerformanceMetrics[]>([]);

  // Cache grounded quantitative context so we never rebuild/sort on every voice query
  const groundedContext = useMemo(
    () => buildGroundedQuantContext(integrated, mlRun),
    [integrated, mlRun]
  );

  const recordPerformanceMetrics = useCallback((metrics: QPerformanceMetrics) => {
    perfLogRef.current = [...perfLogRef.current.slice(-19), metrics];
    if (typeof window !== 'undefined') {
      (window as unknown as { __QUANTIX_Q_PERF__?: QPerformanceMetrics[] }).__QUANTIX_Q_PERF__ =
        perfLogRef.current;
    }
    console.debug('[QUANTIX Q Latency]', metrics);
  }, []);

  // Load available English voices for browser speechSynthesis
  useEffect(() => {
    if (!ttsSupported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      const all = synth.getVoices();
      const english = all
        .filter((v) => v.lang.toLowerCase().startsWith('en'))
        .sort((a, b) => rankEnglishVoice(b) - rankEnglishVoice(a));
      const pool = english.length > 0 ? english : all;
      setVoices(pool);
      setSelectedVoiceUri((prev) => {
        if (prev && pool.some((v) => v.voiceURI === prev)) return prev;
        return pool[0]?.voiceURI ?? '';
      });
    };

    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [ttsSupported]);

  // Scroll chat to newest message
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      speechSessionRef.current += 1;
      speechQueueRef.current = [];
      speechActiveRef.current = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
      }
      recognitionRef.current?.abort();
      if (successTimerRef.current) {
        window.clearTimeout(successTimerRef.current);
      }
    };
  }, []);

  const warmUpSpeech = useCallback(() => {
    if (!ttsSupported) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.paused) synth.resume();
    } catch {
      // Ignore browser audio warm-up restrictions
    }
  }, [ttsSupported]);

  const stopSpeaking = useCallback(() => {
    speechSessionRef.current += 1;
    speechQueueRef.current = [];
    speechActiveRef.current = false;
    speechDoneReceivingRef.current = true;
    firstAudioCallbackRef.current = null;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setRobotState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, [ttsSupported]);

  const pumpSpeechQueue = useCallback(
    (sessionId: number) => {
      if (speechSessionRef.current !== sessionId) return;
      if (speechActiveRef.current) return;

      const nextChunk = speechQueueRef.current.shift();
      if (!nextChunk) {
        if (speechDoneReceivingRef.current) {
          setRobotState('success');
          if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
          successTimerRef.current = window.setTimeout(() => {
            setRobotState((cur) => (cur === 'success' ? 'idle' : cur));
          }, 1400);
        }
        return;
      }

      speechActiveRef.current = true;
      setRobotState('speaking');
      setSubtitleText(nextChunk);

      const synth = window.speechSynthesis;
      const chosenVoice = voices.find((v) => v.voiceURI === selectedVoiceUri) ?? voices[0] ?? null;
      const utter = new SpeechSynthesisUtterance(nextChunk);
      if (chosenVoice) utter.voice = chosenVoice;
      utter.lang = chosenVoice?.lang || 'en-US';
      utter.rate = speechRate;
      utter.pitch = 1.0;
      utter.volume = speechVolume;

      utter.onstart = () => {
        if (speechSessionRef.current !== sessionId) return;
        const cb = firstAudioCallbackRef.current;
        if (cb) {
          firstAudioCallbackRef.current = null;
          cb();
        }
      };

      utter.onend = () => {
        if (speechSessionRef.current !== sessionId) return;
        speechActiveRef.current = false;
        pumpSpeechQueue(sessionId);
      };

      utter.onerror = () => {
        if (speechSessionRef.current !== sessionId) return;
        speechActiveRef.current = false;
        speechQueueRef.current = [];
        setRobotState('error');
        setMicStatusNote('Audio playback was interrupted. Subtitles remain visible below.');
      };

      synth.speak(utter);
    },
    [selectedVoiceUri, speechRate, speechVolume, voices]
  );

  const startSpeechSession = useCallback(
    (onFirstAudio?: () => void): number => {
      if (successTimerRef.current) {
        window.clearTimeout(successTimerRef.current);
      }
      const sessionId = ++speechSessionRef.current;
      speechQueueRef.current = [];
      speechActiveRef.current = false;
      speechDoneReceivingRef.current = false;
      firstAudioCallbackRef.current = onFirstAudio ?? null;

      if (ttsSupported && !muted) {
        const synth = window.speechSynthesis;
        synth.cancel();
        if (synth.paused) synth.resume();
      }
      return sessionId;
    },
    [muted, ttsSupported]
  );

  const enqueueSpeechSegment = useCallback(
    (sessionId: number, rawSegment: string) => {
      if (speechSessionRef.current !== sessionId) return;
      const cleanSegment = formatTextForSpeech(rawSegment);
      if (!cleanSegment) return;

      if (muted || !ttsSupported) {
        setSubtitleText(cleanSegment);
        return;
      }

      const pieces = splitIntoSpeechChunks(cleanSegment);
      if (pieces.length === 0) return;
      speechQueueRef.current.push(...pieces);
      pumpSpeechQueue(sessionId);
    },
    [muted, pumpSpeechQueue, ttsSupported]
  );

  const finishSpeechSession = useCallback(
    (sessionId: number, fullRawText: string) => {
      if (speechSessionRef.current !== sessionId) return;
      setLastSpokenText(fullRawText);
      speechDoneReceivingRef.current = true;

      if (muted || !ttsSupported) {
        setSubtitleText(formatTextForSpeech(fullRawText));
        setRobotState('success');
        if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
        successTimerRef.current = window.setTimeout(() => {
          setRobotState((cur) => (cur === 'success' ? 'idle' : cur));
        }, 1400);
        return;
      }

      if (!speechActiveRef.current && speechQueueRef.current.length === 0) {
        setRobotState('success');
        if (successTimerRef.current) window.clearTimeout(successTimerRef.current);
        successTimerRef.current = window.setTimeout(() => {
          setRobotState((cur) => (cur === 'success' ? 'idle' : cur));
        }, 1400);
      }
    },
    [muted, ttsSupported]
  );

  const speakResponse = useCallback(
    (rawText: string, onFirstAudio?: () => void) => {
      const sessionId = startSpeechSession(onFirstAudio);
      enqueueSpeechSegment(sessionId, rawText);
      finishSpeechSession(sessionId, rawText);
    },
    [enqueueSpeechSegment, finishSpeechSession, startSpeechSession]
  );

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
      }
      return next;
    });
  };

  // Immediately switch Q between Guest Mode and Authenticated Mode without page reload
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (prevUidRef.current === nextUid) return;
    const wasLoggedIn = prevUidRef.current !== null;
    prevUidRef.current = nextUid;

    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    stopSpeaking();
    setLoading(false);
    setSubtitleText('');
    setLastSpokenText('');
    setMicStatusNote(null);
    setInterimTranscript('');
    authEpochRef.current += 1;

    const currentEpoch = authEpochRef.current;
    setMessages((prev) => {
      if (prev.length === 0) return prev;
      return [
        ...prev,
        {
          id: msgIdRef.current++,
          role: 'notice',
          authEpoch: currentEpoch,
          text: nextUid
            ? 'Signed in — full QUANTIX quantitative knowledge is now unlocked.'
            : wasLoggedIn
            ? 'Signed out — Q has returned to Guest Mode.'
            : 'Switched to Guest Mode.',
        },
      ];
    });
  }, [stopSpeaking, user?.uid]);

  const handleAsk = useCallback(
    async (promptText?: string, sttCompletionMs: number | null = null) => {
      const q = (promptText ?? question).trim();
      if (!q || loading) return;

      const askStartMs = performance.now();
      warmUpSpeech();

      const activeEpoch = authEpochRef.current;
      const history: ConversationHistoryTurn[] = [];
      if (isAuthenticated) {
        for (const m of messages) {
          if (m.authEpoch !== activeEpoch) continue;
          if (m.role !== 'user' && m.role !== 'assistant') continue;
          if (!m.text.trim()) continue;
          const prev = history[history.length - 1];
          if (!prev) {
            if (m.role === 'user') history.push({ role: 'user', text: m.text });
            continue;
          }
          if (prev.role !== m.role) {
            history.push({ role: m.role, text: m.text });
          } else {
            history[history.length - 1] = { role: m.role, text: m.text };
          }
        }
        if (history.length > 0 && history[history.length - 1].role === 'user') {
          history.pop();
        }
        if (history.length > 4) {
          history.splice(0, history.length - 4);
        }
      }

      setQuestion('');
      stopSpeaking();
      setMicStatusNote(null);
      setInterimTranscript('');
      setMessages((prev) => [
        ...prev,
        { id: msgIdRef.current++, role: 'user', text: q, authEpoch: activeEpoch },
      ]);

      let firstAudioMs: number | null = null;
      const markFirstAudio = () => {
        if (firstAudioMs === null) {
          firstAudioMs = Number((performance.now() - askStartMs).toFixed(1));
        }
      };

      // 1. Instant client-side lightweight fast-path for greetings, identity, thanks, farewells
      const lightweightReply = tryLightweightConversationalReply(q, isAuthenticated);
      if (lightweightReply) {
        const firstTokenMs = Number((performance.now() - askStartMs).toFixed(1));
        setMessages((prev) => [
          ...prev,
          {
            id: msgIdRef.current++,
            role: 'assistant',
            text: lightweightReply,
            authEpoch: activeEpoch,
            sourceLabel: isAuthenticated ? 'Verified QUANTIX Knowledge' : 'Guest Mode · QUANTIX Intro',
          },
        ]);
        speakResponse(lightweightReply, () => {
          markFirstAudio();
          recordPerformanceMetrics({
            question: q,
            mode: 'fast-path',
            sttCompletionMs,
            backendRequestMs: 0,
            timeToFirstTokenMs: firstTokenMs,
            timeToFirstAudioMs: firstAudioMs,
            totalCompletionMs: Number((performance.now() - askStartMs).toFixed(1)),
            recordedAt: new Date().toISOString(),
          });
        });
        if (muted || !ttsSupported) {
          recordPerformanceMetrics({
            question: q,
            mode: 'fast-path',
            sttCompletionMs,
            backendRequestMs: 0,
            timeToFirstTokenMs: firstTokenMs,
            timeToFirstAudioMs: null,
            totalCompletionMs: firstTokenMs,
            recordedAt: new Date().toISOString(),
          });
        }
        return;
      }

      setLoading(true);
      setRobotState('thinking');

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        let token = isAuthenticated ? await getIdToken() : null;
        const backendStartMs = performance.now();

        const sendStreamRequest = (authToken: string | null) => {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (authToken) {
            headers.Authorization = `Bearer ${authToken}`;
          }
          return fetch('/api/interpret/stream', {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify(
              authToken
                ? {
                    question: q,
                    context: groundedContext,
                    responseDepth,
                    history,
                  }
                : {
                    question: q,
                    responseDepth,
                  }
            ),
          });
        };

        let streamRes = await sendStreamRequest(token);
        if (streamRes.status === 401 && isAuthenticated) {
          token = await getIdToken(true);
          if (token) {
            streamRes = await sendStreamRequest(token);
          }
        }

        const contentType = streamRes.headers.get('content-type') ?? '';
        if (streamRes.ok && streamRes.body && contentType.includes('text/event-stream')) {
          const assistantMsgId = msgIdRef.current++;
          const defaultSourceLabel = token ? 'Gemini AI · Full Access' : 'Guest Mode · QUANTIX Intro';
          setMessages((prev) => [
            ...prev,
            {
              id: assistantMsgId,
              role: 'assistant',
              text: '',
              authEpoch: activeEpoch,
              sourceLabel: defaultSourceLabel,
            },
          ]);

          const sessionId = startSpeechSession(markFirstAudio);
          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = '';
          let accumulatedText = '';
          let speechPendingBuffer = '';
          let firstTokenMs: number | null = null;
          let streamError: string | null = null;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            sseBuffer += decoder.decode(value, { stream: true });

            const lines = sseBuffer.split('\n');
            sseBuffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonPayload = line.slice(5).trim();
              if (!jsonPayload) continue;

              let parsed: {
                type?: string;
                text?: string;
                fullText?: string;
                sourceLabel?: string;
                error?: string;
              };
              try {
                parsed = JSON.parse(jsonPayload);
              } catch {
                continue;
              }

              if (parsed.type === 'delta' && typeof parsed.text === 'string') {
                if (firstTokenMs === null) {
                  firstTokenMs = Number((performance.now() - askStartMs).toFixed(1));
                }
                accumulatedText += parsed.text;
                speechPendingBuffer += parsed.text;

                const liveSnapshot = accumulatedText;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantMsgId ? { ...m, text: liveSnapshot } : m))
                );

                const { readySentences, remainder } = extractReadySpeechSentences(
                  speechPendingBuffer,
                  false
                );
                speechPendingBuffer = remainder;
                for (const sentence of readySentences) {
                  enqueueSpeechSegment(sessionId, sentence);
                }
              } else if (parsed.type === 'done' && typeof parsed.fullText === 'string') {
                accumulatedText = parsed.fullText;
                const finalSource = parsed.sourceLabel;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? {
                          ...m,
                          text: accumulatedText,
                          sourceLabel: finalSource ?? m.sourceLabel,
                        }
                      : m
                  )
                );
              } else if (parsed.type === 'error') {
                streamError = parsed.error || 'Streaming interpretation failed.';
              }
            }
          }

          if ((streamError || !accumulatedText.trim()) && !accumulatedText.trim()) {
            stopSpeaking();
            setRobotState('error');
            const readable = formatReadableError(
              streamError ?? 'No response received from Q. Please try again.'
            );
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, role: 'error', text: readable, failedQuestion: q }
                  : m
              )
            );
            return;
          }

          const { readySentences: tailSentences } = extractReadySpeechSentences(
            speechPendingBuffer,
            true
          );
          for (const sentence of tailSentences) {
            enqueueSpeechSegment(sessionId, sentence);
          }
          finishSpeechSession(sessionId, accumulatedText);

          const backendRequestMs = Number((performance.now() - backendStartMs).toFixed(1));
          const totalCompletionMs = Number((performance.now() - askStartMs).toFixed(1));
          recordPerformanceMetrics({
            question: q,
            mode: 'stream',
            sttCompletionMs,
            backendRequestMs,
            timeToFirstTokenMs: firstTokenMs ?? backendRequestMs,
            timeToFirstAudioMs: firstAudioMs,
            totalCompletionMs,
            recordedAt: new Date().toISOString(),
          });
          return;
        }

        // Fall back to non-streaming /api/interpret if SSE is unavailable
        if (
          streamRes.status === 404 ||
          streamRes.status === 405 ||
          (streamRes.ok && !contentType.includes('text/event-stream'))
        ) {
          const fallbackHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
          };
          if (token) {
            fallbackHeaders.Authorization = `Bearer ${token}`;
          }
          const fallbackRes = streamRes.ok
            ? streamRes
            : await fetch('/api/interpret', {
                method: 'POST',
                headers: fallbackHeaders,
                signal: controller.signal,
                body: JSON.stringify(
                  token
                    ? {
                        question: q,
                        context: groundedContext,
                        responseDepth,
                        history,
                      }
                    : {
                        question: q,
                        responseDepth,
                      }
                ),
              });
          const fallbackData = await fallbackRes.json().catch(() => ({}));
          if (fallbackRes.ok && typeof fallbackData.interpretation === 'string') {
            setMessages((prev) => [
              ...prev,
              {
                id: msgIdRef.current++,
                role: 'assistant',
                text: fallbackData.interpretation,
                authEpoch: activeEpoch,
                sourceLabel:
                  fallbackData.sourceLabel ??
                  (token ? 'Gemini AI · Full Access' : 'Guest Mode · QUANTIX Intro'),
              },
            ]);
            speakResponse(fallbackData.interpretation, markFirstAudio);
            recordPerformanceMetrics({
              question: q,
              mode: 'fallback-json',
              sttCompletionMs,
              backendRequestMs: Number((performance.now() - backendStartMs).toFixed(1)),
              timeToFirstTokenMs: Number((performance.now() - askStartMs).toFixed(1)),
              timeToFirstAudioMs: firstAudioMs,
              totalCompletionMs: Number((performance.now() - askStartMs).toFixed(1)),
              recordedAt: new Date().toISOString(),
            });
            return;
          }
          setRobotState('error');
          setMessages((prev) => [
            ...prev,
            {
              id: msgIdRef.current++,
              role: 'error',
              authEpoch: activeEpoch,
              text: formatReadableError(
                typeof fallbackData.error === 'string'
                  ? fallbackData.error
                  : 'Failed to generate AI interpretation.'
              ),
              failedQuestion: q,
            },
          ]);
          return;
        }

        const errData = await streamRes.json().catch(() => ({}));
        setRobotState('error');
        setMessages((prev) => [
          ...prev,
          {
            id: msgIdRef.current++,
            role: 'error',
            authEpoch: activeEpoch,
            text: formatReadableError(
              typeof errData.error === 'string'
                ? errData.error
                : 'Failed to generate AI interpretation.'
            ),
            failedQuestion: q,
          },
        ]);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (!isAuthenticated) {
          const offlineGuestReply = answerGuestPublicFallback(q);
          setMessages((prev) => [
            ...prev,
            {
              id: msgIdRef.current++,
              role: 'assistant',
              authEpoch: activeEpoch,
              text: offlineGuestReply,
              sourceLabel: 'Guest Mode · QUANTIX Intro',
            },
          ]);
          speakResponse(offlineGuestReply, markFirstAudio);
          recordPerformanceMetrics({
            question: q,
            mode: 'guest-offline',
            sttCompletionMs,
            backendRequestMs: null,
            timeToFirstTokenMs: Number((performance.now() - askStartMs).toFixed(1)),
            timeToFirstAudioMs: firstAudioMs,
            totalCompletionMs: Number((performance.now() - askStartMs).toFixed(1)),
            recordedAt: new Date().toISOString(),
          });
          return;
        }
        setRobotState('error');
        setMessages((prev) => [
          ...prev,
          {
            id: msgIdRef.current++,
            role: 'error',
            authEpoch: activeEpoch,
            text: formatReadableError(
              err instanceof Error ? err.message : 'Network error reaching interpretation service.'
            ),
            failedQuestion: q,
          },
        ]);
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setLoading(false);
      }
    },
    [
      enqueueSpeechSegment,
      finishSpeechSession,
      getIdToken,
      groundedContext,
      isAuthenticated,
      loading,
      messages,
      muted,
      question,
      recordPerformanceMetrics,
      responseDepth,
      speakResponse,
      startSpeechSession,
      stopSpeaking,
      ttsSupported,
      warmUpSpeech,
    ]
  );

  const handleToggleListening = () => {
    if (robotState === 'listening') {
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      recognitionRef.current?.stop();
      setRobotState('idle');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setRobotState('error');
      setMicStatusNote(
        'Voice input is not supported in this browser. You can type your question or select any prompt below.'
      );
      if (!open) onOpen();
      return;
    }

    warmUpSpeech();
    stopSpeaking();
    setMicStatusNote(null);
    setInterimTranscript('');

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognitionRef.current = recognition;

      let latestTranscript = '';
      let finalCaptured = '';
      let dispatched = false;
      let sttStartMs = performance.now();

      const clearSilenceTimer = () => {
        if (silenceTimerRef.current) {
          window.clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }
      };

      const dispatchTranscript = (rawText: string) => {
        if (dispatched) return;
        clearSilenceTimer();
        const cleaned = rawText.trim();
        if (cleaned.length < 2) {
          setRobotState('idle');
          setMicStatusNote('Question was too brief to understand. Please speak clearly or type below.');
          return;
        }
        dispatched = true;
        const sttDurationMs = Number((performance.now() - sttStartMs).toFixed(1));
        setInterimTranscript('');
        try {
          recognition.stop();
        } catch {
          // Ignore if recognition already stopped
        }
        void handleAsk(cleaned, sttDurationMs);
      };

      recognition.onstart = () => {
        sttStartMs = performance.now();
        setRobotState('listening');
        setSubtitleText('Listening... Speak your question clearly.');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }

        if (finalText.trim()) {
          finalCaptured = finalText.trim();
          latestTranscript = finalCaptured;
          setQuestion(finalCaptured);
          // Dispatch immediately on isFinal without waiting 2-4s for slow browser onend
          dispatchTranscript(finalCaptured);
          return;
        }

        if (interim.trim()) {
          const trimmedInterim = interim.trim();
          latestTranscript = trimmedInterim;
          setInterimTranscript(trimmedInterim);
          setQuestion(trimmedInterim);
          setSubtitleText(`Hearing: "${trimmedInterim}"`);

          // Trailing silence auto-finalize (~950ms) so Q doesn't hang on long silence timeouts
          clearSilenceTimer();
          silenceTimerRef.current = window.setTimeout(() => {
            if (!dispatched && latestTranscript.trim().length >= 2) {
              dispatchTranscript(latestTranscript);
            }
          }, 950);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        clearSilenceTimer();
        if (dispatched) return;
        const code = event.error;
        setRobotState('error');
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setMicStatusNote(
            'Microphone access was denied. Enable microphone permission in browser settings or type your question below.'
          );
        } else if (code === 'no-speech') {
          setMicStatusNote('No speech was detected. Click the microphone to try again or type below.');
        } else if (code === 'audio-capture') {
          setMicStatusNote('No microphone device was detected. Type your question below instead.');
        } else {
          setMicStatusNote(`Voice recognition stopped (${code}). You can type your question anytime.`);
        }
      };

      recognition.onend = () => {
        clearSilenceTimer();
        if (dispatched) return;
        const fallbackText = (finalCaptured || latestTranscript).trim();
        if (fallbackText.length >= 2) {
          dispatchTranscript(fallbackText);
        } else {
          setRobotState((cur) => (cur === 'listening' ? 'idle' : cur));
        }
      };

      recognition.start();
    } catch {
      setRobotState('error');
      setMicStatusNote(
        'Unable to start microphone capture in this browser context. Please type your question below.'
      );
    }
  };

  return (
    <>
      {/* Floating Interactive Robot Q Mascot */}
      {!open && (
        <div className="fixed bottom-3 right-3 sm:bottom-5 sm:right-5 z-40 flex flex-col items-end gap-2 max-w-[calc(100vw-1.5rem)]">
          {/* Compact Live Caption / Listening Strip above floating robot */}
          {(robotState === 'speaking' || robotState === 'listening') && subtitleText && (
            <div className="w-[min(320px,calc(100vw-1.5rem))] sm:w-[340px] rounded-xl border border-[#C5A66A]/45 bg-[#101C2C]/95 px-3 py-2 shadow-2xl space-y-1">
              <div className="flex items-center justify-between text-[10px] font-mono text-[#C5A66A]">
                <span>Q · {STATE_TEXT[robotState]}</span>
                <div className="flex items-center gap-2">
                  {robotState === 'speaking' && (
                    <button
                      type="button"
                      onClick={stopSpeaking}
                      className="text-[#D8DEE5]/80 hover:text-[#F3F0E9]"
                      aria-label="Stop speaking"
                    >
                      Stop
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpen}
                    className="text-[#C5A66A] hover:underline"
                  >
                    Open Q
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-[#F3F0E9] leading-relaxed line-clamp-3">
                {subtitleText}
              </p>
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 rounded-2xl border border-[#C5A66A]/45 bg-[#101C2C]/95 backdrop-blur-sm px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-2xl">
            <button
              type="button"
              onClick={onOpen}
              className="flex items-center gap-2 text-left group pr-0.5 sm:pr-1"
              aria-label="Open Meet Q voice assistant"
            >
              <QuantixRobotAvatar state={robotState} size="sm" />
              <div className="pr-0.5 sm:pr-1">
                <div className="text-xs font-semibold text-[#F3F0E9] group-hover:text-[#C5A66A] transition-colors whitespace-nowrap">
                  <span className="sm:hidden">Q</span>
                  <span className="hidden sm:inline">Meet Q</span>
                </div>
                <div className="hidden sm:block text-[10px] font-mono text-[#D8DEE5]/70 whitespace-nowrap">
                  {STATE_TEXT[robotState]} · {isAuthenticated ? 'Full Access' : 'Guest Mode'}
                </div>
              </div>
            </button>

            <div className="h-6 sm:h-7 w-px bg-[#263C52]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => {
                onOpen();
                handleToggleListening();
              }}
              className={`rounded-lg p-1.5 sm:p-2 transition-colors ${
                robotState === 'listening'
                  ? 'bg-[#C5A66A] text-[#101C2C]'
                  : 'bg-[#0B1523] border border-[#263C52] text-[#C5A66A] hover:border-[#C5A66A]'
              }`}
              title={sttSupported ? 'Ask Q by voice' : 'Voice input unsupported in this browser'}
              aria-label="Ask Q with microphone"
            >
              {sttSupported ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4 opacity-60" />}
            </button>

            {robotState === 'speaking' && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="rounded-lg bg-[#0B1523] border border-[#263C52] p-1.5 sm:p-2 text-[#F3F0E9] hover:border-[#C5A66A]"
                title="Stop speaking"
                aria-label="Stop speaking"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Upgraded Meet Q Voice & Research Assistant Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/65" onClick={onClose} />
          <aside
            className="relative z-10 flex h-[100dvh] w-full sm:max-w-xl flex-col border-l border-[#263C52] bg-[#101C2C]"
            aria-label="Meet Q Quantitative Voice Assistant"
          >
            {/* Header with Animated Q Mascot */}
            <div className="flex items-center justify-between border-b border-[#263C52] px-3.5 sm:px-5 py-3 gap-2.5">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                <QuantixRobotAvatar state={robotState} size="md" className="shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-editorial text-base sm:text-lg font-semibold text-[#F3F0E9] truncate">
                      Meet Q · QUANTIX
                    </h2>
                    <span className="text-[11px] font-mono text-[#C5A66A] whitespace-nowrap">
                      · {STATE_TEXT[robotState]}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#D8DEE5]/75 truncate">
                    {isAuthenticated
                      ? 'Full Knowledge Active · Voice-enabled quantitative assistant'
                      : 'Guest Mode · Introductory QUANTIX overview'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex items-center gap-1 rounded-md border border-[#263C52] bg-[#0B1523] px-2 py-1 text-[10px] font-medium text-[#D8DEE5]/80 hover:border-[#C5A66A] hover:text-[#F3F0E9]"
                    title="Sign out (returns Q to Guest Mode)"
                    aria-label="Sign out"
                  >
                    <LogOut className="h-3 w-3 text-[#C5A66A]" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md p-1.5 text-[#D8DEE5]/70 hover:bg-[#263C52] hover:text-[#F3F0E9] shrink-0"
                  aria-label="Minimize Meet Q assistant"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Classroom Audio & Playback Control Bar */}
            <div className="border-b border-[#263C52]/80 bg-[#0C1624] px-5 py-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium border transition-colors ${
                      muted
                        ? 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                        : 'border-[#263C52] bg-[#101C2C] text-[#D8DEE5] hover:border-[#C5A66A]'
                    }`}
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#C5A66A]" />}
                    <span>{muted ? 'Muted' : 'Audio On'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!lastSpokenText}
                    onClick={() => lastSpokenText && speakResponse(lastSpokenText)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#263C52] bg-[#101C2C] px-2.5 py-1 text-[#D8DEE5] hover:border-[#C5A66A] disabled:opacity-40"
                  >
                    <RotateCcw className="h-3 w-3 text-[#C5A66A]" />
                    <span>Replay</span>
                  </button>

                  <button
                    type="button"
                    disabled={robotState !== 'speaking'}
                    onClick={stopSpeaking}
                    className="inline-flex items-center gap-1 rounded-md border border-[#263C52] bg-[#101C2C] px-2.5 py-1 text-[#D8DEE5] hover:border-[#C5A66A] disabled:opacity-40"
                  >
                    <Square className="h-3 w-3 fill-current text-[#C5A66A]" />
                    <span>Stop</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex items-center rounded-md border border-[#263C52] bg-[#0B1523] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setResponseDepth('concise')}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        responseDepth === 'concise'
                          ? 'bg-[#C5A66A] text-[#101C2C]'
                          : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
                      }`}
                    >
                      Concise
                    </button>
                    <button
                      type="button"
                      onClick={() => setResponseDepth('deep')}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        responseDepth === 'deep'
                          ? 'bg-[#C5A66A] text-[#101C2C]'
                          : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
                      }`}
                    >
                      Deep
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAudioSettings((s) => !s)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 transition-colors ${
                      showAudioSettings
                        ? 'border-[#C5A66A] bg-[#16263A] text-[#F3F0E9]'
                        : 'border-[#263C52] bg-[#101C2C] text-[#D8DEE5]/80 hover:text-[#F3F0E9]'
                    }`}
                    aria-label="Toggle voice and audio settings"
                  >
                    <SlidersHorizontal className="h-3 w-3 text-[#C5A66A]" />
                    <span>Voice</span>
                  </button>
                </div>
              </div>

              {showAudioSettings && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#263C52]/70 text-[11px]">
                  <div>
                    <label className="block text-[#D8DEE5]/70 mb-1">English Voice</label>
                    <select
                      value={selectedVoiceUri}
                      onChange={(e) => setSelectedVoiceUri(e.target.value)}
                      disabled={!ttsSupported || voices.length === 0}
                      className="w-full rounded border border-[#263C52] bg-[#0B1523] px-2 py-1 text-[11px] text-[#F3F0E9]"
                    >
                      {voices.length === 0 ? (
                        <option value="">Default System Voice</option>
                      ) : (
                        voices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <div className="flex justify-between text-[#D8DEE5]/70 mb-1">
                      <span>Speed</span>
                      <span className="font-mono text-[#C5A66A]">{speechRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={1.25}
                      step={0.05}
                      value={speechRate}
                      onChange={(e) => setSpeechRate(Number(e.target.value))}
                      className="w-full accent-[#C5A66A]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[#D8DEE5]/70 mb-1">
                      <span>Volume</span>
                      <span className="font-mono text-[#C5A66A]">{Math.round(speechVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={speechVolume}
                      onChange={(e) => setSpeechVolume(Number(e.target.value))}
                      className="w-full accent-[#C5A66A]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Live Subtitles Display (Classroom Projector Friendly) */}
            {(subtitleText || robotState === 'listening') && (
              <div className="border-b border-[#263C52] bg-[#09121F] px-5 py-2.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-[#C5A66A]">
                  <span>LIVE SUBTITLES · {STATE_TEXT[robotState].toUpperCase()}</span>
                  <span>{muted ? 'Speaker Muted' : ttsSupported ? 'System Audio Output' : 'TTS Unavailable'}</span>
                </div>
                <p className="text-xs text-[#F3F0E9] leading-relaxed">
                  {interimTranscript ? `Hearing: "${interimTranscript}"` : subtitleText}
                </p>
              </div>
            )}

            {/* Guest Mode Access Banner (shown ONLY when unauthenticated) */}
            {!user && (
              <div className="mx-3.5 sm:mx-5 mt-3 rounded-lg border border-[#263C52] bg-[#0B1523] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#D8DEE5]/80 leading-snug max-w-sm">
                  Q is in Guest Mode with introductory QUANTIX answers. Sign up or log in to unlock full technical, mathematical, and engine knowledge.
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={() => {
                      if (googleLoading) return;
                      setMicStatusNote(null);
                      setGoogleLoading(true);
                      void signInWithGoogle()
                        .catch((err) => {
                          setMicStatusNote(
                            err instanceof Error ? err.message : 'Google Sign-In could not be completed.'
                          );
                        })
                        .finally(() => {
                          setGoogleLoading(false);
                        });
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-[#C5A66A] px-2.5 py-1 text-[11px] font-semibold text-[#101C2C] hover:bg-[#D5B87E] whitespace-nowrap disabled:opacity-60"
                  >
                    <ShieldCheck className="h-3 w-3" />
                    <span>{googleLoading ? 'Signing in...' : 'Google Sign-In'}</span>
                  </button>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="inline-flex items-center gap-1 rounded-md border border-[#263C52] bg-[#101C2C] px-2.5 py-1 text-[11px] font-medium text-[#D8DEE5] hover:border-[#C5A66A] hover:text-[#F3F0E9] whitespace-nowrap"
                    >
                      <LogIn className="h-3 w-3 text-[#C5A66A]" />
                      <span>Sign In</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Classroom & Presentation Prompts */}
            <div className="border-b border-[#263C52]/80 px-3.5 sm:px-5 py-2.5 space-y-1.5">
              <div className="text-[10px] font-mono text-[#D8DEE5]/65">
                {isAuthenticated ? 'PRESENTATION & ANALYTICAL PROMPTS' : 'GUEST EXPLORATION PROMPTS'}
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {(isAuthenticated ? CLASSROOM_PROMPTS : GUEST_PROMPTS).map((sq) => (
                  <button
                    key={sq}
                    type="button"
                    onClick={() => {
                      setQuestion(sq);
                      void handleAsk(sq);
                    }}
                    className="shrink-0 text-left text-[11px] text-[#D8DEE5] hover:text-[#C5A66A] bg-[#0B1523] hover:bg-[#162436] border border-[#263C52] rounded-md px-2.5 py-1.5 transition-colors whitespace-nowrap"
                  >
                    {sq}
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation History */}
            <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-3.5 space-y-3">
              {messages.length === 0 && (
                <div className="rounded-lg border border-[#263C52] bg-[#0B1523] p-3.5 sm:p-4 text-xs text-[#D8DEE5]/85 leading-relaxed space-y-2">
                  <div className="font-semibold text-[#F3F0E9]">
                    {isAuthenticated
                      ? 'Hello, I am Q — your QUANTIX Quantitative Research Assistant.'
                      : 'Hello, I am Q — your QUANTIX Assistant (Guest Mode).'}
                  </div>
                  <p>
                    {isAuthenticated
                      ? 'Full knowledge access is active. Click the microphone to ask aloud, select any prompt above, or type below to explore all QUANTIX modules, algorithms, formulas, and live outputs.'
                      : 'I can greet you, introduce QUANTIX, and guide you to get started. Sign up or log in to unlock my complete knowledge of QUANTIX algorithms, mathematics, and research engines.'}
                  </p>
                </div>
              )}

              {messages.map((m) =>
                m.role === 'notice' ? (
                  <div
                    key={m.id}
                    className="rounded-md border border-[#C5A66A]/35 bg-[#16263A]/60 px-3 py-1.5 text-center text-[11px] font-mono text-[#C5A66A]"
                  >
                    {m.text}
                  </div>
                ) : (
                  <div
                    key={m.id}
                    className={`rounded-lg p-3 sm:p-3.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#263C52] text-[#F3F0E9] ml-4 sm:ml-8'
                        : m.role === 'error'
                        ? 'bg-rose-950/50 border border-rose-800/60 text-rose-200'
                        : 'bg-[#0B1523] border border-[#263C52] text-[#D8DEE5] mr-2 sm:mr-4 space-y-2'
                    }`}
                  >
                    <div>{m.text}</div>
                    {m.role === 'error' && m.failedQuestion && (
                      <div className="mt-2 pt-2 border-t border-rose-800/40 flex justify-end">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleAsk(m.failedQuestion)}
                          className="inline-flex items-center gap-1 rounded border border-rose-700/60 bg-rose-900/40 px-2.5 py-1 text-[10px] font-medium text-rose-100 hover:bg-rose-900/70 disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Retry</span>
                        </button>
                      </div>
                    )}
                    {m.role === 'assistant' && (
                      <div className="flex items-center justify-between pt-2 border-t border-[#263C52]/70 text-[10px] text-[#D8DEE5]/60">
                        <span>{m.sourceLabel ?? 'Verified Output'}</span>
                        <button
                          type="button"
                          onClick={() => speakResponse(m.text)}
                          className="inline-flex items-center gap-1 text-[#C5A66A] hover:underline font-medium"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>Replay Audio</span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#C5A66A]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Q is analyzing active QUANTIX engine state...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Browser Support / Microphone Permission Notice */}
            {(micStatusNote || !sttSupported) && (
              <div className="mx-3.5 sm:mx-5 mb-2 rounded-lg border border-amber-500/35 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200 leading-snug">
                {micStatusNote ||
                  'Microphone speech recognition is unavailable in this browser. Type your question or click any prompt above; spoken audio output remains active.'}
              </div>
            )}

            {/* Dual Input: Voice Microphone + Text Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAsk();
              }}
              className="border-t border-[#263C52] px-3.5 sm:px-4 py-3 flex items-center gap-2"
            >
              <button
                type="button"
                onClick={handleToggleListening}
                disabled={loading}
                className={`inline-flex items-center justify-center rounded-lg px-2.5 sm:px-3 py-2 text-xs font-semibold transition-colors shrink-0 ${
                  robotState === 'listening'
                    ? 'bg-[#C5A66A] text-[#101C2C]'
                    : sttSupported
                    ? 'border border-[#C5A66A]/45 bg-[#16263A] text-[#C5A66A] hover:border-[#C5A66A]'
                    : 'border border-[#263C52] bg-[#0B1523] text-[#D8DEE5]/50'
                }`}
                title={
                  sttSupported
                    ? robotState === 'listening'
                      ? 'Stop listening'
                      : 'Speak question via microphone'
                    : 'Speech recognition unavailable in this browser'
                }
                aria-label={robotState === 'listening' ? 'Stop microphone' : 'Start microphone'}
              >
                {robotState === 'listening' ? (
                  <MicOff className="h-4 w-4" />
                ) : sttSupported ? (
                  <Mic className="h-4 w-4" />
                ) : (
                  <MicOff className="h-4 w-4" />
                )}
              </button>

              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask Q or type..."
                className="flex-1 min-w-0 rounded-lg border border-[#263C52] bg-[#0B1523] px-3 py-2 text-xs text-[#F3F0E9] placeholder:text-[#D8DEE5]/45 focus:border-[#C5A66A] focus:outline-none"
              />

              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A66A] px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] disabled:opacity-50 shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Ask Q</span>
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
};
