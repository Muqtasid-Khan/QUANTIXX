import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  fetchOrCreateUserProfile,
  updateUserProfile,
  type UserProfileRecord,
} from '../services/workspaceService';

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  authReady: boolean;
  isDemoSandbox: boolean;
  enterDemoSandbox: () => void;
  exitDemoSandbox: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (
    updates: Pick<UserProfileRecord, 'displayName' | 'institution' | 'role' | 'preferredMode' | 'defaultCapital'>
  ) => Promise<UserProfileRecord>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';
  const msg = err instanceof Error ? err.message : String(err);
  const combined = `${code} ${msg}`;

  if (combined.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in the Firebase Console Authentication > Sign-in method tab. Use Google Sign-In below (enabled now) or enable Email/Password in Firebase Console.';
  }
  if (combined.includes('auth/cancelled-popup-request')) {
    return 'Previous Google Sign-In window was superseded or cancelled. Please complete the open popup or click Google Sign-In once.';
  }
  if (combined.includes('auth/popup-blocked')) {
    return 'Browser popup was blocked. Please allow popups for this preview window and retry Google Sign-In.';
  }
  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Sign-in window was closed before completion.';
  }
  if (combined.includes('auth/invalid-credential') || combined.includes('auth/wrong-password')) {
    return 'Invalid email address or password. Use Password Recovery if needed.';
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Login instead.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'Password must be at least 6 characters long.';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Network error while contacting Firebase Authentication. Please check your connection and retry.';
  }
  return msg;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isDemoSandbox, setIsDemoSandbox] = useState(false);
  const googleSignInPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setIsDemoSandbox(false);
        try {
          const prof = await fetchOrCreateUserProfile(nextUser);
          setProfile(prof);
        } catch {
          setProfile({
            uid: nextUser.uid,
            displayName: nextUser.displayName ?? 'Researcher',
            institution: 'Independent Research',
            role: 'researcher',
            preferredMode: 'explore',
            defaultCapital: 10_000_000,
          });
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (googleSignInPromiseRef.current) {
      return googleSignInPromiseRef.current;
    }

    const request = (async () => {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (err) {
        throw new Error(normalizeAuthError(err));
      } finally {
        googleSignInPromiseRef.current = null;
      }
    })();

    googleSignInPromiseRef.current = request;
    return request;
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(normalizeAuthError(err));
    }
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
      }
      await sendEmailVerification(cred.user);
    } catch (err) {
      throw new Error(normalizeAuthError(err));
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(normalizeAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Sign in first to verify your email.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setIsDemoSandbox(false);
  }, []);

  const saveProfile = useCallback(
    async (
      updates: Pick<UserProfileRecord, 'displayName' | 'institution' | 'role' | 'preferredMode' | 'defaultCapital'>
    ) => {
      if (!auth.currentUser) throw new Error('Authentication required.');
      const next = await updateUserProfile(auth.currentUser, updates);
      setProfile(next);
      return next;
    },
    []
  );

  const getIdToken = useCallback(async (forceRefresh = false) => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken(forceRefresh);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isDemoSandbox,
        enterDemoSandbox: () => setIsDemoSandbox(true),
        exitDemoSandbox: () => setIsDemoSandbox(false),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        resendVerificationEmail,
        logout,
        saveProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider.');
  return ctx;
}
