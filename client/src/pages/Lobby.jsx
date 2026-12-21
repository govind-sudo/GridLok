import { Bot, Code2, Radio, Swords, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { connectSocket, ensureSocketConnected, socket } from '../api/socket';
import AngularCard from '../components/ui/AngularCard';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import { useAuth } from '../context/AuthContext';
import { playSound } from '../utils/sound';
import { getRankInfo } from '../utils/tiers';

const QUEUES = [
  {
    id: 'blitz',
    time: '5 MIN',
    title: 'Blitz Arena',
    mixLabel: '4 problems (2E / 2M) · Sprint circuit',
    maxRange: 300,
    color: '#00ff88',
    glow: 'rgba(0, 255, 136, 0.36)',
    gradient: 'linear-gradient(155deg, rgba(6, 78, 59, 0.38), rgba(11, 13, 20, 0.96))',
  },
  {
    id: 'rapid',
    time: '10 MIN',
    title: 'Rapid Arena',
    mixLabel: '4 problems (1E / 2M / 1H) · Balanced duel',
    maxRange: 400,
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.4)',
    gradient: 'linear-gradient(155deg, rgba(88, 28, 135, 0.42), rgba(11, 13, 20, 0.96))',
  },
  {
    id: 'classic',
    time: '20 MIN',
    title: 'Classic Arena',
    mixLabel: '5 problems (1E / 2M / 2H) · Deep mastery',
    maxRange: 500,
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.38)',
    gradient: 'linear-gradient(155deg, rgba(12, 74, 110, 0.42), rgba(11, 13, 20, 0.96))',
  },
];

const ARENA_TIPS = [
  'Tip: First Blood grants instant momentum — secure an early solve on Problem 1.',
  'Tip: Wrong submissions break tie-breakers. Run visible and custom edge cases first!',
  'Tip: Winning after trailing by 2+ points unlocks the rare Clutch Reversal badge.',
  'Tip: Every problem category levels up your 7 DSA combat classes from Lv.1 to Lv.10.',
  'Tip: Use Ctrl/Cmd + Enter to Run and Ctrl/Cmd + Shift + Enter to Submit inside matches.',
];

function formatElapsed(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function Lobby() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [queuedMode, setQueuedMode] = useState(null);
  const [joinedAt, setJoinedAt] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [tipIdx, setTipIdx] = useState(0);
  const [error, setError] = useState('');
  const [activeMatch, setActiveMatch] = useState(null);
  const [challengeControl, setChallengeControl] = useState('rapid');
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [launchingBot, setLaunchingBot] = useState(null);

  useEffect(() => {
    connectSocket();

    api
      .get('/matches/active')
      .then((res) => {
        if (res.data.match) {
          setActiveMatch(res.data.match);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onJoined = ({ timeControl, joinedAt: serverJoinedAt }) => {
      setError('');
      setQueuedMode(timeControl);
      setJoinedAt(serverJoinedAt || Date.now());
      setElapsedSec(0);
    };

    const onLeft = () => {
      setQueuedMode(null);
      setJoinedAt(null);
      setElapsedSec(0);
    };

    const onQueueError = ({ message, matchId }) => {
      setError(message || 'Matchmaking error');
      setQueuedMode(null);
      setJoinedAt(null);
      setLaunchingBot(null);
      if (matchId) {
        navigate(`/match/${matchId}`);
      }
    };

    const onMatchFound = (payload) => {
      playSound('matchFound');
      setQueuedMode(null);
      setJoinedAt(null);
      setLaunchingBot(null);
      navigate(`/match/${payload.matchId}`, { state: { foundPayload: payload } });
    };

    const onConnectError = (err) => {
      setLaunchingBot(null);
      setError(err?.message || 'Unable to connect to game server');
    };

    socket.on('queue:joined', onJoined);
    socket.on('queue:left', onLeft);
    socket.on('queue:error', onQueueError);
    socket.on('match:found', onMatchFound);
    socket.on('connect_error', onConnectError);

    return () => {
      socket.off('queue:joined', onJoined);
      socket.off('queue:left', onLeft);
      socket.off('queue:error', onQueueError);
      socket.off('match:found', onMatchFound);
      socket.off('connect_error', onConnectError);
    };
  }, [navigate]);

  useEffect(() => {
    if (!queuedMode || !joinedAt) return;
    const id = setInterval(() => {
      const sec = Math.max(0, Math.floor((Date.now() - joinedAt) / 1000));
      setElapsedSec(sec);
      if (sec > 0 && sec % 5 === 0) {
        setTipIdx((prev) => (prev + 1) % ARENA_TIPS.length);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [queuedMode, joinedAt]);

  useEffect(() => {
    const requeue = searchParams.get('requeue');
    if (requeue && QUEUES.some((q) => q.id === requeue) && !queuedMode) {
      setSearchParams({}, { replace: true });
      const emitJoin = () => socket.emit('queue:join', { timeControl: requeue });
      if (socket.connected) {
        emitJoin();
      } else {
        socket.once('connect', emitJoin);
      }
    }
  }, [queuedMode, searchParams, setSearchParams]);

  const handleJoinQueue = async (timeControl) => {
    setError('');
    try {
      await ensureSocketConnected();
      socket.emit('queue:join', { timeControl });
    } catch (err) {
      setError(err?.message || 'Unable to reach matchmaking server');
    }
  };

  const handleCancelQueue = () => {
    socket.emit('queue:leave');
  };

  const handlePlayBot = async (timeControl) => {
    setError('');
    setLaunchingBot(timeControl);
    try {
      await ensureSocketConnected();
      socket.emit('match:play_bot', { timeControl });
    } catch (err) {
      setLaunchingBot(null);
      setError(err?.message || 'Unable to start bot match');
    }
  };

  const handleCreateChallenge = async () => {
    setError('');
    setCreatingChallenge(true);
    try {
      const { data } = await api.post('/challenges', {
        timeControl: challengeControl,
      });
      navigate(`/challenge/${data.challenge.code}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create challenge');
    } finally {
      setCreatingChallenge(false);
    }
  };

  const searchRange = queuedMode
    ? Math.min(
        QUEUES.find((q) => q.id === queuedMode)?.maxRange || 300,
        100 + Math.floor(elapsedSec / 10) * 50
      )
    : 100;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end">
        <SectionHeader
          kicker="Ranked 1v1 Matchmaking"
          title="Deployment Lobby"
          accentColor="#00ff88"
        />

        <div className="flex flex-wrap items-center gap-3">
          <div className="clip-angular-sm flex items-center gap-2 border border-white/10 bg-panel p-1.5">
            <select
              aria-label="Friend challenge time control"
              value={challengeControl}
              onChange={(e) => setChallengeControl(e.target.value)}
              className="rounded bg-surface px-2.5 py-1.5 font-mono text-xs text-white outline-none"
            >
              <option value="blitz">Blitz 5m</option>
              <option value="rapid">Rapid 10m</option>
              <option value="classic">Classic 20m</option>
            </select>
            <GlowButton
              size="sm"
              variant="purple"
              onClick={handleCreateChallenge}
              disabled={creatingChallenge}
            >
              <Users className="h-3.5 w-3.5" />
              {creatingChallenge ? 'Creating...' : 'Challenge Friend'}
            </GlowButton>
          </div>

          <Link to="/practice">
            <GlowButton size="sm" variant="ghost">
              <Code2 className="h-3.5 w-3.5" />
              Practice Mode
            </GlowButton>
          </Link>
        </div>
      </div>

      {activeMatch && (
        <AngularCard
          tierTheme={{
            border: 'rgba(0,255,136,0.6)',
            glow: 'rgba(0,255,136,0.35)',
            gradient: 'linear-gradient(135deg, rgba(6,78,59,0.5), rgba(15,16,24,0.96))',
          }}
          innerClassName="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
        >
          <div>
            <p className="font-mono text-xs font-bold uppercase tracking-wider text-neon-green">
              Match In Progress
            </p>
            <p className="mt-0.5 text-sm text-zinc-200">
              You have an active {activeMatch.timeControl} duel. Rejoin before timeout or forfeit.
            </p>
          </div>
          <Link to={`/match/${activeMatch.matchId}`}>
            <GlowButton size="md">Rejoin Match →</GlowButton>
          </Link>
        </AngularCard>
      )}

      {error && (
        <div className="clip-angular-sm border border-rose-500/45 bg-rose-500/10 px-4 py-3 font-mono text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Radar Matchmaking Screen */}
      {queuedMode && (
        <AngularCard
          variant="hero"
          tierTheme={{
            border: 'rgba(168,85,247,0.65)',
            glow: 'rgba(168,85,247,0.4)',
            gradient: 'linear-gradient(135deg, rgba(59,7,100,0.45), rgba(11,13,20,0.98))',
          }}
          innerClassName="flex flex-col items-center justify-between gap-6 p-6 md:flex-row"
        >
          <div className="flex items-center gap-5">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-neon-purple/40" />
              <div className="absolute inset-3 rounded-full border border-neon-purple/30" />
              <div className="absolute inset-6 rounded-full border border-neon-green/40" />
              <div
                className="animate-radar absolute inset-0 rounded-full"
                style={{
                  background:
                    'conic-gradient(from 0deg, rgba(168,85,247,0.55) 0deg, rgba(0,255,136,0.2) 55deg, transparent 90deg)',
                }}
              />
              <Radio className="relative z-10 h-6 w-6 text-neon-green" />
            </div>

            <div>
              <div className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-neon-purple">
                <span className="h-2 w-2 animate-ping rounded-full bg-neon-purple" />
                Scanning Ranked Queue · {queuedMode.toUpperCase()}
              </div>
              <div className="mt-1 flex items-baseline gap-4">
                <span className="font-display text-3xl font-black text-white">
                  {formatElapsed(elapsedSec)}
                </span>
                <span className="font-mono text-xs text-zinc-300">
                  Window: ±{searchRange} Elo
                </span>
              </div>
              <p className="mt-2 max-w-lg text-xs text-zinc-300">
                {ARENA_TIPS[tipIdx]}
              </p>
            </div>
          </div>

          <GlowButton variant="danger" size="md" onClick={handleCancelQueue}>
            Cancel Search
          </GlowButton>
        </AngularCard>
      )}

      {/* 3 Game-Mode Queue Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        {QUEUES.map((q) => {
          const rating = user?.ratings?.[q.id] ?? 1200;
          const rankInfo = getRankInfo(rating, user?.conquerorRank);
          const isSearchingThis = queuedMode === q.id;
          const isBusy = Boolean(queuedMode || activeMatch || launchingBot);

          return (
            <AngularCard
              key={q.id}
              hoverable={!isBusy}
              tierTheme={{
                border: `${q.color}66`,
                glow: q.glow,
                gradient: q.gradient,
              }}
              innerClassName="flex flex-col justify-between p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="clip-blade px-3 py-1 font-display text-xs font-black text-obsidian"
                    style={{ backgroundColor: q.color }}
                  >
                    {q.time}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-white">{rating}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center gap-3.5 rounded-lg border border-white/10 bg-black/30 p-3.5">
                  <RankCrest
                    rating={rating}
                    leaderboardRank={user?.conquerorRank}
                    size="md"
                    showLabel
                    showProgress
                  />
                </div>

                <h2 className="mt-5 font-display text-2xl font-black uppercase tracking-wide text-white">
                  {q.title}
                </h2>
                <p className="mt-1.5 text-sm text-zinc-300">{q.mixLabel}</p>
                <p className="mt-2 font-mono text-xs text-zinc-400">
                  Matchmaking: ±100 Elo (widens to ±{q.maxRange}) · {rankInfo.label}
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                {isSearchingThis ? (
                  <GlowButton
                    variant="danger"
                    size="md"
                    onClick={handleCancelQueue}
                    className="w-full"
                  >
                    Cancel ({formatElapsed(elapsedSec)})
                  </GlowButton>
                ) : (
                  <GlowButton
                    size="md"
                    disabled={isBusy}
                    onClick={() => handleJoinQueue(q.id)}
                    className="w-full"
                  >
                    <Swords className="h-4 w-4" />
                    Enter Queue
                  </GlowButton>
                )}

                {import.meta.env.DEV && (
                  <GlowButton
                    variant="ghost"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handlePlayBot(q.id)}
                    className="w-full"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    {launchingBot === q.id ? 'Launching Bot Match...' : 'Play vs Bot (Unrated)'}
                  </GlowButton>
                )}
              </div>
            </AngularCard>
          );
        })}
      </div>
    </div>
  );
}
