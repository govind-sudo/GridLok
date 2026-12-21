import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import { connectSocket, socket } from '../api/socket';
import { useAuth } from '../context/AuthContext';

export default function Challenge() {
  const { code } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [challenge, setChallenge] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    connectSocket();

    api
      .get(`/challenges/${code}`)
      .then((res) => {
        setChallenge(res.data.challenge);
        socket.emit('challenge:join_room', { code });
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Challenge not found');
      })
      .finally(() => setLoading(false));

    const onUpdate = (updated) => {
      setChallenge(updated);
    };
    const onChallengeError = ({ message }) => {
      setError(message || 'Challenge error');
    };
    const onMatchFound = (payload) => {
      navigate(`/match/${payload.matchId}`, { state: { foundPayload: payload } });
    };

    socket.on('challenge:update', onUpdate);
    socket.on('challenge:error', onChallengeError);
    socket.on('match:found', onMatchFound);

    return () => {
      socket.off('challenge:update', onUpdate);
      socket.off('challenge:error', onChallengeError);
      socket.off('match:found', onMatchFound);
    };
  }, [code, navigate]);

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center font-mono text-sm text-zinc-400">
        Loading private challenge room...
      </div>
    );
  }

  if (error && !challenge) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-border bg-surface p-8">
          <h1 className="text-2xl font-bold text-white">Challenge Unavailable</h1>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <Link
            to="/lobby"
            className="mt-6 inline-block rounded-xl bg-neon-green px-5 py-2.5 text-sm font-bold text-obsidian"
          >
            Back to Lobby
          </Link>
        </div>
      </div>
    );
  }

  const isCreator = challenge?.creator?._id === user?.id;
  const myRatedVote = isCreator
    ? challenge?.ratedVotes?.creator
    : challenge?.ratedVotes?.opponent;

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-3xl border border-border bg-surface p-8">
        <span className="font-mono text-xs font-bold uppercase tracking-widest text-neon-purple">
          Private Friend Challenge • {challenge.timeControl.toUpperCase()}
        </span>
        <h1 className="mt-2 text-3xl font-bold text-white">Duel Room</h1>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-panel px-4 py-3 font-mono text-xs">
          <span className="truncate text-zinc-300">{window.location.href}</span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="shrink-0 rounded-lg bg-neon-green px-3 py-1.5 font-bold text-obsidian"
          >
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 font-mono text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-neon-green/30 bg-panel p-4">
            <div className="font-mono text-[10px] uppercase text-zinc-500">
              Host
            </div>
            <div className="mt-1 text-lg font-bold text-white">
              {challenge.creator?.username}
            </div>
            <div className="font-mono text-xs text-neon-green">
              {challenge.creator?.ratings?.[challenge.timeControl] ?? 1200} Elo
            </div>
          </div>

          <div className="rounded-xl border border-neon-purple/30 bg-panel p-4">
            <div className="font-mono text-[10px] uppercase text-zinc-500">
              Challenger
            </div>
            {challenge.opponent ? (
              <>
                <div className="mt-1 text-lg font-bold text-white">
                  {challenge.opponent.username}
                </div>
                <div className="font-mono text-xs text-neon-purple">
                  {challenge.opponent.ratings?.[challenge.timeControl] ?? 1200} Elo
                </div>
              </>
            ) : (
              <div className="mt-2 font-mono text-xs text-zinc-400">
                Waiting for friend to open link...
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between rounded-xl border border-border bg-panel p-4">
          <div>
            <div className="text-sm font-semibold text-white">
              Match Mode: {challenge.isRated ? 'RATED' : 'UNRATED'}
            </div>
            <div className="font-mono text-xs text-zinc-400">
              Both players must toggle Rated ON to affect Elo.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              socket.emit('challenge:toggle_rated', {
                code,
                wantRated: !myRatedVote,
              })
            }
            className={`rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition ${
              myRatedVote
                ? 'bg-neon-purple text-white'
                : 'border border-border bg-surface text-zinc-300'
            }`}
          >
            {myRatedVote ? 'Rated: YES' : 'Rated: NO'}
          </button>
        </div>

        <button
          type="button"
          disabled={!challenge.opponent || challenge.status !== 'waiting'}
          onClick={() => socket.emit('challenge:accept', { code })}
          className="mt-6 w-full rounded-xl bg-neon-green py-3.5 text-sm font-bold text-obsidian shadow-neon-green transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {challenge.opponent
            ? `Accept & Start ${challenge.isRated ? 'Rated' : 'Unrated'} Match`
            : 'Waiting for Friend...'}
        </button>
      </div>
    </div>
  );
}
