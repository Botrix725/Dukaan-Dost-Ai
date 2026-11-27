import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { BrandMark } from './BrandMark';
import {
  loginWithEmailOrPhone,
  loginWithGoogle,
  mapAuthErrorMessage,
  registerShopkeeperAccount,
  sendShopkeeperPasswordReset,
} from '../services/firebase/authService';

type AuthMode = 'login' | 'register' | 'forgot';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  activeUserEmail?: string | null;
  onBackToApp?: () => void;
  onLogoutCurrent?: () => Promise<void>;
  onAuthSuccess?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'login',
  activeUserEmail = null,
  onBackToApp,
  onLogoutCurrent,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<AuthMode>(initialMode);

  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [resetEmail, setResetEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsProviderHint, setNeedsProviderHint] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');

  const clearStatus = () => {
    setErrorMsg('');
    setInfoMsg('');
    setNeedsProviderHint(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    if (!identifier.trim() || !loginPassword) {
      setErrorMsg('Please enter your email or phone number and password.');
      return;
    }
    setLoading(true);
    try {
      await loginWithEmailOrPhone({
        identifier,
        password: loginPassword,
        rememberMe,
      });
      onAuthSuccess?.();
    } catch (err) {
      const mapped = mapAuthErrorMessage(err);
      setErrorMsg(mapped.message);
      setNeedsProviderHint(Boolean(mapped.needsEmailProviderEnable));
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (!regPhone.trim() || regPhone.replace(/[^0-9]/g, '').length < 7) {
      setErrorMsg('Please enter a valid phone number.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await registerShopkeeperAccount({
        fullName,
        email: regEmail,
        phone: regPhone,
        password: regPassword,
      });
      onAuthSuccess?.();
    } catch (err) {
      const mapped = mapAuthErrorMessage(err);
      setErrorMsg(mapped.message);
      setNeedsProviderHint(Boolean(mapped.needsEmailProviderEnable));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearStatus();
    setLoading(true);
    try {
      await loginWithGoogle(rememberMe);
      onAuthSuccess?.();
    } catch (err) {
      const mapped = mapAuthErrorMessage(err);
      setErrorMsg(mapped.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearStatus();
    setLoading(true);
    try {
      await sendShopkeeperPasswordReset(resetEmail);
      setInfoMsg('Password reset email sent. Check your inbox and return to log in.');
    } catch (err) {
      const mapped = mapAuthErrorMessage(err);
      setErrorMsg(mapped.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--dd-bg)] text-[var(--dd-text)] flex flex-col justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <BrandMark size={52} />
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--dd-text)]">
            Dukaan Dost AI
          </h1>
          <p className="text-sm text-[var(--dd-text-muted)] max-w-xs leading-relaxed">
            Just speak in Tamil, Hindi, or English. Your shop notes, credit, and balances stay organized.
          </p>
        </div>

        {activeUserEmail && (
          <div className="rounded-2xl bg-[var(--dd-accent-soft)] border border-[var(--dd-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <span className="text-[var(--dd-text-muted)]">Signed in as </span>
              <span className="font-semibold text-[var(--dd-accent-ink)] break-all">
                {activeUserEmail}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onBackToApp && (
                <button
                  type="button"
                  onClick={onBackToApp}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--dd-surface)] text-[var(--dd-text)] font-semibold border border-[var(--dd-border)] cursor-pointer"
                >
                  Back to Shop
                </button>
              )}
              {onLogoutCurrent && (
                <button
                  type="button"
                  onClick={() => void onLogoutCurrent()}
                  className="min-h-[34px] px-3 rounded-xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] font-semibold cursor-pointer"
                >
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 sm:p-8 shadow-[0_6px_28px_rgba(31,30,36,0.05)] space-y-5">
          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--dd-surface-subtle)]">
              <button
                type="button"
                onClick={() => {
                  clearStatus();
                  setMode('login');
                }}
                className={`min-h-[42px] rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[var(--dd-surface)] text-[var(--dd-text)] shadow-xs'
                    : 'text-[var(--dd-text-muted)]'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  clearStatus();
                  setMode('register');
                }}
                className={`min-h-[42px] rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[var(--dd-surface)] text-[var(--dd-text)] shadow-xs'
                    : 'text-[var(--dd-text-muted)]'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] text-xs leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {needsProviderHint && (
                  <p className="opacity-90">
                    Open Firebase Console → Authentication → Sign-in method → Enable Email/Password.
                  </p>
                )}
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--dd-success-soft)] text-[var(--dd-success)] text-xs leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                  Email or Phone Number
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="shop@example.com or 9876543210"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[46px] pl-4 pr-11 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((s) => !s)}
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--dd-text-muted)] cursor-pointer"
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-[var(--dd-text-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[var(--dd-accent)] rounded"
                  />
                  <span>Remember me</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    clearStatus();
                    setResetEmail(identifier.includes('@') ? identifier : '');
                    setMode('forgot');
                  }}
                  className="font-medium text-[var(--dd-accent-ink)] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold hover:bg-[var(--dd-accent-hover)] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Login</span>
              </button>

              <div className="relative py-1 flex items-center">
                <div className="flex-1 border-t border-[var(--dd-border)]" />
                <span className="px-3 text-xs text-[var(--dd-text-muted)]">or</span>
                <div className="flex-1 border-t border-[var(--dd-border)]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[48px] rounded-2xl border border-[var(--dd-border)] bg-[var(--dd-surface)] text-sm font-medium text-[var(--dd-text)] hover:bg-[var(--dd-bg)] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>

              <p className="text-center text-xs text-[var(--dd-text-muted)] pt-1">
                New to Dukaan Dost?{' '}
                <button
                  type="button"
                  onClick={() => {
                    clearStatus();
                    setMode('register');
                  }}
                  className="font-semibold text-[var(--dd-accent-ink)] hover:underline cursor-pointer"
                >
                  Create account
                </button>
              </p>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={(e) => void handleRegisterSubmit(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Karthik Rajan"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="karthik@example.com"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={regPhone}
                  onChange={(e) => setRegPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full min-h-[46px] pl-4 pr-11 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((s) => !s)}
                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center text-[var(--dd-text-muted)] cursor-pointer"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Confirm Password
                </label>
                <input
                  type={showRegPassword ? 'text' : 'password'}
                  required
                  value={regConfirmPassword}
                  onChange={(e) => setRegConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold hover:bg-[var(--dd-accent-hover)] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Create Account</span>
              </button>

              <p className="text-center text-xs text-[var(--dd-text-muted)] pt-1">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    clearStatus();
                    setMode('login');
                  }}
                  className="font-semibold text-[var(--dd-accent-ink)] hover:underline cursor-pointer"
                >
                  Login
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={(e) => void handleResetSubmit(e)} className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold">Reset Password</h2>
                <p className="text-xs text-[var(--dd-text-muted)] mt-1">
                  Enter your registered email address and we will send you a password reset link.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="shop@example.com"
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm focus:outline-none focus:border-[var(--dd-accent)]"
                />
              </div>
              <div className="flex gap-2.5">
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 min-h-[46px] rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Send Reset Link</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearStatus();
                    setMode('login');
                  }}
                  className="min-h-[46px] px-4 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Back
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
