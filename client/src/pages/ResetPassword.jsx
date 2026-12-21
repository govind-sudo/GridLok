import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import GlowButton from '../components/ui/GlowButton';

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/reset-password', { token, password });
      setSuccessMsg(data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Reset failed or link expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12">
      <AngularCard variant="hero" className="w-full max-w-md" innerClassName="space-y-5 p-8">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-neon-green">Security</p>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">Choose New Password</h1>
        </div>

        {!token ? (
          <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            Missing reset token. Please request a new reset link.
          </div>
        ) : successMsg ? (
          <div className="space-y-4">
            <div className="rounded border border-neon-green/40 bg-neon-green/10 p-3 text-xs text-neon-green">
              {successMsg}
            </div>
            <Link to="/login" className="block">
              <GlowButton className="w-full">Sign In with New Password</GlowButton>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}
            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400">New Password</label>
              <input
                type="password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded border border-white/10 bg-panel px-4 py-3 text-sm text-white outline-none focus:border-neon-green"
              />
            </div>
            <div>
              <label className="block font-mono text-xs uppercase text-zinc-400">Confirm Password</label>
              <input
                type="password"
                minLength={6}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1.5 w-full rounded border border-white/10 bg-panel px-4 py-3 text-sm text-white outline-none focus:border-neon-green"
              />
            </div>
            <GlowButton type="submit" disabled={loading} className="w-full">
              {loading ? 'Updating...' : 'Reset Password'}
            </GlowButton>
          </form>
        )}
      </AngularCard>
    </div>
  );
}
