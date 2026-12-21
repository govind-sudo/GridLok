import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Login({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpToken, setTotpToken] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const googleEnabled = import.meta.env.VITE_GOOGLE_AUTH_ENABLED === 'true';
  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

  const { login, signup, isAuthenticated, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/lobby';

  useEffect(() => {
    setMode(initialMode);
    setError('');
  }, [initialMode]);

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const isSignup = mode === 'signup';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setNeedsTwoFactor(false);
    setTotpToken('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isSignup) {
      const trimmedUser = username.trim();
      if (trimmedUser.length < 3 || trimmedUser.length > 20) {
        setError('Username must be between 3 and 20 characters');
        return;
      }
      if (!email.trim()) {
        setError('Email is required');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
      if (!acceptedLegal) {
        setError('You must accept the Terms of Service, Privacy Policy, and Fair Play Policy');
        return;
      }
    } else if (!email.trim() || !password) {
      setError('Email/username and password are required');
      return;
    }

    setSubmitting(true);
    try {
      if (isSignup) {
        await signup({
          username: username.trim(),
          email: email.trim(),
          password,
          acceptedLegal,
        });
      } else {
        await login({
          email: email.trim(),
          password,
          ...(totpToken ? { totpToken } : {}),
        });
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err.response?.data?.requiresTwoFactor) {
        setNeedsTwoFactor(true);
      }
      const message =
        err.response?.data?.message || 'Authentication failed. Please try again.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-border bg-surface p-8 shadow-2xl">
        <div className="mb-6 flex rounded-xl border border-border bg-panel p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              !isSignup
                ? 'bg-neon-green text-obsidian shadow-neon-green'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={`flex-1 rounded-lg py-2 text-sm font-semibold transition ${
              isSignup
                ? 'bg-neon-purple text-white shadow-neon-purple'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        <div className="mb-6">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-neon-purple">
            {isSignup ? 'Create Fighter Profile' : 'Player Access'}
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
            {isSignup ? 'Join Grid' : 'Sign in to Grid'}
            <span className="text-neon-green">Lok</span>
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {isSignup
              ? 'Claim your handle and start at 1200 Elo across all formats.'
              : 'Enter your credentials to jump back into the arena.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isSignup && (
            <div>
              <label
                htmlFor="username"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="byte_phantom"
                minLength={3}
                maxLength={20}
                autoComplete="username"
                className="mt-1.5 w-full rounded-xl border border-border bg-panel px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-neon-purple"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
            >
              {isSignup ? 'Email' : 'Email or Username'}
            </label>
            <input
              id="email"
              type={isSignup ? 'email' : 'text'}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isSignup ? 'coder@gridlok.gg' : 'coder@gridlok.gg or handle'}
              autoComplete={isSignup ? 'email' : 'username'}
              className="mt-1.5 w-full rounded-xl border border-border bg-panel px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-neon-green"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-400"
              >
                Password
              </label>
              {!isSignup && (
                <Link to="/forgot-password" className="font-mono text-[11px] text-neon-purple hover:underline">
                  Forgot Password?
                </Link>
              )}
            </div>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              minLength={6}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              className="mt-1.5 w-full rounded-xl border border-border bg-panel px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none transition focus:border-neon-purple"
            />
          </div>

          {!isSignup && needsTwoFactor && (
            <div>
              <label htmlFor="totpToken" className="block text-xs font-semibold uppercase tracking-wider text-amber-300">
                Authenticator 2FA Code
              </label>
              <input
                id="totpToken"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpToken}
                onChange={(e) => setTotpToken(e.target.value)}
                placeholder="123456"
                className="mt-1.5 w-full rounded-xl border border-amber-400/50 bg-panel px-4 py-3 font-mono text-sm tracking-widest text-white outline-none focus:border-amber-300"
              />
            </div>
          )}

          {isSignup && (
            <label className="flex items-start gap-2.5 text-xs text-zinc-400">
              <input
                type="checkbox"
                checked={acceptedLegal}
                onChange={(e) => setAcceptedLegal(e.target.checked)}
                required
                className="mt-0.5 h-4 w-4 accent-neon-green"
              />
              <span>
                I agree to the{' '}
                <Link to="/terms" target="_blank" className="text-neon-green hover:underline">
                  Terms of Service
                </Link>
                ,{' '}
                <Link to="/privacy" target="_blank" className="text-neon-green hover:underline">
                  Privacy Policy
                </Link>
                , and{' '}
                <Link to="/fair-play" target="_blank" className="text-neon-purple hover:underline">
                  Fair Play Policy
                </Link>
                .
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`mt-2 w-full rounded-xl py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
              isSignup
                ? 'bg-neon-purple text-white shadow-neon-purple hover:brightness-110'
                : 'bg-neon-green text-obsidian shadow-neon-green hover:brightness-110'
            }`}
          >
            {submitting
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
                ? 'Create Account'
                : 'Sign In'}
          </button>

          {googleEnabled && (
            <a
              href={`${apiBase}/auth/google`}
              className="mt-2 flex w-full items-center justify-center rounded-xl border border-white/15 bg-panel py-2.5 font-mono text-xs font-semibold text-zinc-200 transition hover:border-white/35"
            >
              Continue with Google
            </a>
          )}
        </form>
      </div>
    </div>
  );
}
