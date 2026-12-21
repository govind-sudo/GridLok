import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import GlowButton from '../components/ui/GlowButton';
import { useAuth } from '../context/AuthContext';

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const { refreshUser } = useAuth();
  const token = searchParams.get('token') || '';
  const type = searchParams.get('type') || 'verify_email';

  const [status, setStatus] = useState(token ? 'loading' : 'error');
  const [message, setMessage] = useState(
    token ? 'Verifying your token...' : 'Missing verification token.'
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .get('/auth/verify-email', { params: { token, type } })
      .then((res) => {
        if (!active) return;
        setStatus('success');
        setMessage(res.data?.message || 'Email verified!');
        refreshUser();
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(err.response?.data?.message || 'Verification failed or link expired.');
      });
    return () => {
      active = false;
    };
  }, [refreshUser, token, type]);

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12">
      <AngularCard variant="hero" className="w-full max-w-md" innerClassName="space-y-5 p-8 text-center">
        {status === 'loading' && <Loader2 className="mx-auto h-10 w-10 animate-spin text-neon-green" />}
        {status === 'success' && <CheckCircle2 className="mx-auto h-12 w-12 text-neon-green" />}
        {status === 'error' && <XCircle className="mx-auto h-12 w-12 text-rose-400" />}

        <h1 className="font-display text-2xl font-black uppercase text-white">
          {status === 'loading'
            ? 'Verifying Email'
            : status === 'success'
              ? 'Email Confirmed'
              : 'Verification Failed'}
        </h1>
        <p className="text-sm text-zinc-300">{message}</p>
        <div className="pt-2">
          <Link to="/lobby">
            <GlowButton size="md" className="w-full">
              Go to Arena Lobby
            </GlowButton>
          </Link>
        </div>
      </AngularCard>
    </div>
  );
}
