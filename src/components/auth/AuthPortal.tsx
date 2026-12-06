import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Loader2, Lock, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export type AuthViewMode = 'login' | 'signup' | 'reset';

interface AuthPortalProps {
  initialMode?: AuthViewMode;
  onSuccess?: () => void;
  onBackToDiscover?: () => void;
  onContinueSandbox?: () => void;
  isModal?: boolean;
  protectedNotice?: string;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  initialMode = 'login',
  onSuccess,
  onBackToDiscover,
  onContinueSandbox,
  isModal = false,
  protectedNotice,
}) => {
  const { signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        onSuccess?.();
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password);
        setInfo('Account created and verification email sent. Please verify your email to unlock cloud saves.');
        onSuccess?.();
      } else {
        await sendPasswordReset(email);
        setInfo('Password reset link sent to your email address.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication request failed.');
    } finally {
      setLoading(false);
    }
  };

  const card = (
    <div className="w-full max-w-md rounded-2xl border border-[#C5A66A]/30 bg-[#101C2C] p-4 sm:p-8 shadow-2xl space-y-5 sm:space-y-6 min-w-0">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <span className="font-editorial text-2xl font-bold tracking-tight text-[#F3F0E9]">
              QUANTIX
            </span>
            <div className="text-[10px] font-mono text-[#D8DEE5]/60">
              Quantitative Investment Intelligence Platform
            </div>
          </div>
          {onBackToDiscover && (
            <button
              type="button"
              onClick={onBackToDiscover}
              className="inline-flex items-center gap-1 text-xs text-[#D8DEE5]/80 hover:text-[#C5A66A] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Discover</span>
            </button>
          )}
        </div>
        <h2 className="font-editorial text-2xl font-semibold text-[#F3F0E9]">
          {mode === 'login'
            ? 'Researcher Workspace Sign In'
            : mode === 'signup'
            ? 'Create Quantitative Account'
            : 'Password Recovery'}
        </h2>
        <p className="text-xs text-[#D8DEE5]/80 leading-relaxed">
          {protectedNotice ||
            'Authenticate with Firebase to unlock your persistent portfolio archive, experiment reproducibility ledger, uploaded datasets, and AI research assistant.'}
        </p>
      </div>

      {/* Primary Verified Sign-In */}
      <button
        type="button"
        onClick={handleGoogle}
        disabled={loading}
        className="w-full flex items-center justify-center gap-2.5 rounded-lg bg-[#C5A66A] px-4 py-2.5 text-xs font-semibold text-[#101C2C] hover:bg-[#D5B87E] transition-colors disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ShieldCheck className="h-4 w-4" />
        )}
        <span>Continue with Google (Instant Verified Access)</span>
      </button>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-[#263C52]" />
        <span className="mx-3 shrink text-[11px] font-mono text-[#D8DEE5]/60">
          OR EMAIL CREDENTIALS
        </span>
        <div className="flex-grow border-t border-[#263C52]" />
      </div>

      {/* Mode Switch Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#0A1320] p-1 border border-[#263C52]/80">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
            setInfo(null);
          }}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            mode === 'login' ? 'bg-[#263C52] text-[#F3F0E9]' : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
          }`}
        >
          Login
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError(null);
            setInfo(null);
          }}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            mode === 'signup' ? 'bg-[#263C52] text-[#F3F0E9]' : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
          }`}
        >
          Sign Up
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('reset');
            setError(null);
            setInfo(null);
          }}
          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
            mode === 'reset' ? 'bg-[#263C52] text-[#F3F0E9]' : 'text-[#D8DEE5]/70 hover:text-[#F3F0E9]'
          }`}
        >
          Recovery
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'signup' && (
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#D8DEE5]">Full Name</label>
            <div className="relative">
              <UserPlus className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#D8DEE5]/50" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Ayesha Siddiqui"
                className="w-full rounded-lg border border-[#263C52] bg-[#0B1523] pl-9 pr-3 py-2 text-xs text-[#F3F0E9] placeholder:text-[#D8DEE5]/40 focus:border-[#C5A66A] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="space-y-1">
          <label className="block text-[11px] font-medium text-[#D8DEE5]">Email Address</label>
          <div className="relative">
            <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#D8DEE5]/50" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="researcher@institution.edu"
              className="w-full rounded-lg border border-[#263C52] bg-[#0B1523] pl-9 pr-3 py-2 text-xs text-[#F3F0E9] placeholder:text-[#D8DEE5]/40 focus:border-[#C5A66A] focus:outline-none"
            />
          </div>
        </div>

        {mode !== 'reset' && (
          <div className="space-y-1">
            <label className="block text-[11px] font-medium text-[#D8DEE5]">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#D8DEE5]/50" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-[#263C52] bg-[#0B1523] pl-9 pr-3 py-2 text-xs text-[#F3F0E9] placeholder:text-[#D8DEE5]/40 focus:border-[#C5A66A] focus:outline-none"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-[11px] text-rose-200 leading-relaxed">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-[11px] text-emerald-200 leading-relaxed">
            {info}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#C5A66A]/45 bg-[#263C52] px-4 py-2.5 text-xs font-semibold text-[#F3F0E9] hover:bg-[#314D69] transition-colors disabled:opacity-60"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#C5A66A]" />
          <span>
            {mode === 'login'
              ? 'Sign In with Email'
              : mode === 'signup'
              ? 'Create Researcher Account'
              : 'Send Password Reset Link'}
          </span>
        </button>
      </form>

      {onContinueSandbox && (
        <div className="border-t border-[#263C52]/80 pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-[#D8DEE5]/70">Evaluating without an account?</span>
          <button
            type="button"
            onClick={onContinueSandbox}
            className="font-semibold text-[#C5A66A] hover:underline whitespace-nowrap"
          >
            Open Read-Only Demo Sandbox
          </button>
        </div>
      )}

      <div className="pt-2 border-t border-[#263C52]/50 text-center text-[10px] text-[#D8DEE5]/50">
        Integrated Quantitative Finance &amp; Investment Decision Support System · Developed by Muqtasid Khan
      </div>
    </div>
  );

  if (isModal) {
    return card;
  }

  return (
    <div className="min-h-screen bg-[#0A1320] flex items-center justify-center px-4 py-10">
      {card}
    </div>
  );
};
