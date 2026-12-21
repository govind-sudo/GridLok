import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import GlowButton from '../components/ui/GlowButton';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSubmittedMsg('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setSubmittedMsg(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to process request right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12">
      <AngularCard variant="hero" className="w-full max-w-md" innerClassName="space-y-5 p-8">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-neon-purple">Account Recovery</p>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">Reset Password</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Enter your account email and we will send a single-use 30-minute reset link.
          </p>
        </div>

        {submittedMsg && (
          <div className="rounded border border-neon-green/40 bg-neon-green/10 p-3 text-xs text-neon-green">
            {submittedMsg}
          </div>
        )}
        {error && (
          <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reset-email" className="block font-mono text-xs uppercase text-zinc-400">
              Email Address
            </label>
            <input
              id="reset-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="mt-1.5 w-full rounded border border-white/10 bg-panel px-4 py-3 text-sm text-white outline-none focus:border-neon-purple"
            />
          </div>
          <GlowButton type="submit" disabled={loading} className="w-full">
            {loading ? 'Sending...' : 'Send Reset Link'}
          </GlowButton>
        </form>

        <div className="text-center text-xs text-zinc-400">
          Remembered your credentials?{' '}
          <Link to="/login" className="text-neon-green hover:underline">
            Back to Sign In
          </Link>
        </div>
      </AngularCard>
    </div>
  );
}
