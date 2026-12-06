import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email?: string;
    emailVerified: boolean;
  };
}

let cachedAdminApp: App | null = null;

interface CachedTokenEntry {
  uid: string;
  email?: string;
  emailVerified: boolean;
  expiresAtMs: number;
}

const verifiedTokenCache = new Map<string, CachedTokenEntry>();
const MAX_TOKEN_CACHE_ENTRIES = 200;

function getFirebaseAdminApp(): App | null {
  if (cachedAdminApp) return cachedAdminApp;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
      projectId?: string;
    };
    if (!raw.projectId || raw.projectId === 'remixed-project-id') {
      return null;
    }
    cachedAdminApp = getApps().length
      ? getApp()
      : initializeApp({ projectId: raw.projectId });
    return cachedAdminApp;
  } catch {
    return null;
  }
}

type TokenVerificationResult =
  | { status: 'missing' }
  | { status: 'authenticated'; user: { uid: string; email?: string; emailVerified: boolean } }
  | { status: 'invalid'; statusCode: number; error: string };

async function verifyBearerToken(req: AuthenticatedRequest): Promise<TokenVerificationResult> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { status: 'missing' };
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { status: 'invalid', statusCode: 401, error: 'Empty Bearer authentication token.' };
  }

  const tokenDigest = crypto.createHash('sha256').update(idToken).digest('hex');
  const now = Date.now();
  const cached = verifiedTokenCache.get(tokenDigest);
  if (cached && cached.expiresAtMs > now) {
    return {
      status: 'authenticated',
      user: {
        uid: cached.uid,
        email: cached.email,
        emailVerified: cached.emailVerified,
      },
    };
  }
  if (cached) {
    verifiedTokenCache.delete(tokenDigest);
  }

  const adminApp = getFirebaseAdminApp();
  if (!adminApp) {
    return {
      status: 'invalid',
      statusCode: 503,
      error: 'Authentication verification service is not configured.',
    };
  }

  try {
    // verifyIdToken(token) needs no IAM role and works on Starter Tier & user-owned projects.
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    const authUser = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
    };
    const tokenExpMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 - 30_000 : now + 60_000;
    const cacheUntil = Math.min(tokenExpMs, now + 5 * 60_000);
    if (cacheUntil > now) {
      if (verifiedTokenCache.size >= MAX_TOKEN_CACHE_ENTRIES) {
        const oldestKey = verifiedTokenCache.keys().next().value;
        if (oldestKey) verifiedTokenCache.delete(oldestKey);
      }
      verifiedTokenCache.set(tokenDigest, {
        ...authUser,
        expiresAtMs: cacheUntil,
      });
    }
    return { status: 'authenticated', user: authUser };
  } catch {
    return {
      status: 'invalid',
      statusCode: 401,
      error: 'Your session token is invalid or expired. Please sign in again.',
    };
  }
}

export async function resolveOptionalFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const result = await verifyBearerToken(req);
  if (result.status === 'invalid') {
    res.status(result.statusCode).json({ error: result.error });
    return;
  }
  req.authUser = result.status === 'authenticated' ? result.user : undefined;
  next();
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const result = await verifyBearerToken(req);
  if (result.status === 'missing') {
    res.status(401).json({
      error: 'Authentication required. Please sign in to access this QUANTIX service.',
    });
    return;
  }
  if (result.status === 'invalid') {
    res.status(result.statusCode).json({ error: result.error });
    return;
  }
  req.authUser = result.user;
  next();
}
