import { CURRENT_SEASON, getClassForTopics, getLevelInfo, getSeasonDaysLeft } from '@config/progression.js';
import { formatCountdownHMS, getSecondsUntilISTMidnight } from '@config/istTime.js';
import { Calendar, Clock, Code2, Flame, Shield, Snowflake, Swords, Trophy, Users, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { socket } from '../api/socket';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import { ClassBadge } from '../components/ui/ClassIcon';
import DailyMissionsPanel from '../components/ui/DailyMissionsPanel';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import StatChip from '../components/ui/StatChip';
import XPBar from '../components/ui/XPBar';
import { useAuth } from '../context/AuthContext';
import { getHighestRating, getProblemRatingTierColor, getRankInfo } from '../utils/tiers';

const MODES = [
  {
    id: 'blitz',
    name: 'BLITZ',
    time: '5 MIN',
    problems: '4 Problems (2E / 2M)',
    tagline: 'Hyper-speed array & hash bursts.',
    color: '#00ff88',
    glow: 'rgba(0, 255, 136, 0.35)',
    gradient: 'linear-gradient(160deg, rgba(6, 78, 59, 0.38), rgba(11, 13, 20, 0.96))',
  },
  {
    id: 'rapid',
    name: 'RAPID',
    time: '10 MIN',
    problems: '4 Problems (1E / 2M / 1H)',
    tagline: 'Standard circuit. Graphs, DP & strategy.',
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.4)',
    gradient: 'linear-gradient(160deg, rgba(88, 28, 135, 0.4), rgba(11, 13, 20, 0.96))',
  },
  {
    id: 'classic',
    name: 'CLASSIC',
    time: '20 MIN',
    problems: '5 Problems (1E / 2M / 2H)',
    tagline: 'Deep endurance gauntlet for masterminds.',
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.38)',
    gradient: 'linear-gradient(160deg, rgba(12, 74, 110, 0.4), rgba(11, 13, 20, 0.96))',
  },
];

function ModeArt({ modeId, color }) {
  if (modeId === 'blitz') {
    return (
      <svg viewBox="0 0 160 80" className="h-20 w-full opacity-80">
        <path d="M10 65 L55 20 L85 45 L145 10" fill="none" stroke={color} strokeWidth="2.5" />
        <polygon points="88,12 68,42 84,42 74,68 102,34 86,34" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="1.5" />
      </svg>
    );
  }
  if (modeId === 'rapid') {
    return (
      <svg viewBox="0 0 160 80" className="h-20 w-full opacity-80">
        <circle cx="80" cy="40" r="28" fill="none" stroke={color} strokeOpacity="0.4" strokeDasharray="6 4" strokeWidth="2" />
        <polygon points="80,14 104,40 80,66 56,40" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="2" />
        <circle cx="80" cy="40" r="6" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 160 80" className="h-20 w-full opacity-80">
      <polygon points="80,10 112,26 106,58 80,72 54,58 48,26" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="2" />
      <path d="M30 62 L52 46 M130 62 L108 46" stroke={color} strokeWidth="2" />
      <polygon points="80,26 90,42 80,56 70,42" fill={color} />
    </svg>
  );
}

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [topLeaders, setTopLeaders] = useState([]);
  const [recentMatches, setRecentMatches] = useState([]);
  const [dailyInfo, setDailyInfo] = useState(null);
  const [countdownSec, setCountdownSec] = useState(() => getSecondsUntilISTMidnight());

  const daysLeft = getSeasonDaysLeft();
  const peakRating = Math.max(getHighestRating(user?.ratings), user?.seasonBestRating ?? 1200);
  const rankInfo = getRankInfo(getHighestRating(user?.ratings), user?.conquerorRank);
  const peakRank = getRankInfo(peakRating, user?.conquerorRank);
  const lvInfo = getLevelInfo(user?.xp ?? 0);

  useEffect(() => {
    api
      .get('/leaderboard?timeControl=rapid')
      .then((res) => setTopLeaders((res.data.leaders || []).slice(0, 5)))
      .catch(() => {});

    api
      .get('/daily/today')
      .then((res) => setDailyInfo(res.data))
      .catch(() => {});

    if (isAuthenticated) {
      api
        .get('/matches/me/history')
        .then((res) => setRecentMatches((res.data.history || []).slice(0, 4)))
        .catch(() => {});
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const id = setInterval(() => {
      setCountdownSec(getSecondsUntilISTMidnight());
    }, 1000);
    const onStatsUpdate = (payload) => {
      setDailyInfo((prev) =>
        prev && payload?.dateKey === prev.dateKey
          ? { ...prev, stats: payload.stats || prev.stats }
          : prev
      );
    };
    const onNewChallenge = () => {
      api.get('/daily/today').then((res) => setDailyInfo(res.data)).catch(() => {});
    };
    socket.on('daily:stats_update', onStatsUpdate);
    socket.on('daily:new_challenge', onNewChallenge);
    return () => {
      clearInterval(id);
      socket.off('daily:stats_update', onStatsUpdate);
      socket.off('daily:new_challenge', onNewChallenge);
    };
  }, []);

  const wins = user?.wins ?? 0;
  const losses = user?.losses ?? 0;
  const totalMatches = wins + losses + (user?.draws ?? 0);
  const winRate = totalMatches > 0 ? `${Math.round((wins / totalMatches) * 100)}%` : '0%';

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-7 sm:px-6">
      {/* Season Banner */}
      <div className="clip-angular-sm flex flex-wrap items-center justify-between gap-3 border border-neon-purple/40 bg-gradient-to-r from-purple-950/60 via-panel/90 to-emerald-950/40 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="clip-blade bg-neon-purple px-2.5 py-0.5 font-display text-[10px] font-black uppercase tracking-widest text-white">
            {CURRENT_SEASON.id}
          </span>
          <span className="font-hud text-xs font-bold uppercase tracking-wider text-white sm:text-sm">
            {CURRENT_SEASON.name}
          </span>
          <span className="hidden font-mono text-[11px] text-zinc-400 md:inline">
            // {CURRENT_SEASON.splitLabel}
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono text-xs">
          {isAuthenticated && (
            <span className="text-zinc-300">
              Season Best:{' '}
              <span className="font-bold" style={{ color: peakRank.theme.accentText }}>
                {peakRank.label}
              </span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <Calendar className="h-3.5 w-3.5" />
            {daysLeft}d left
          </span>
        </div>
      </div>

      {/* Top Hero: Player Card + Find A Match */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Player Card */}
        <AngularCard
          tierTheme={isAuthenticated ? rankInfo.theme : null}
          className="lg:col-span-5"
          innerClassName="flex flex-col justify-between p-6"
        >
          {isAuthenticated ? (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar
                    avatarId={user.avatarId || 'bronze-01'}
                    frameTier={user.frameTier || 'bronze'}
                    level={lvInfo.level}
                    size="lg"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-xl font-black uppercase tracking-wide text-white">
                        {user.username}
                      </h2>
                      {(user.loginStreak?.count ?? 0) > 0 && (
                        <span className="clip-angular-sm inline-flex items-center gap-1 bg-amber-400/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                          <Flame className="h-3 w-3" />
                          {user.loginStreak.count}
                        </span>
                      )}
                    </div>
                    <p
                      className="mt-0.5 font-hud text-sm font-bold uppercase"
                      style={{ color: rankInfo.theme.accentText }}
                    >
                      {rankInfo.label} · {rankInfo.rating} Elo
                    </p>
                    <Link
                      to="/profile"
                      className="mt-1 inline-block font-mono text-[11px] text-zinc-400 underline-offset-2 hover:text-neon-green hover:underline"
                    >
                      Inspect Player Card →
                    </Link>
                  </div>
                </div>
                <RankCrest
                  rating={rankInfo.rating}
                  leaderboardRank={user.conquerorRank}
                  size="md"
                />
              </div>

              <div className="mt-5 space-y-4">
                <RankCrest
                  rating={rankInfo.rating}
                  leaderboardRank={user.conquerorRank}
                  size="xs"
                  showPips={false}
                  showProgress
                />
                <XPBar totalXp={user.xp ?? 0} />
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                <StatChip label="Wins" value={wins} icon={Trophy} accentColor="#00ff88" />
                <StatChip label="Win Rate" value={winRate} icon={Swords} accentColor="#38bdf8" />
                <StatChip
                  label="Streak"
                  value={user.winStreak ?? 0}
                  icon={Flame}
                  accentColor="#fbbf24"
                />
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col justify-between">
              <div>
                <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-neon-green">
                  Operative Status: Unranked
                </span>
                <h2 className="mt-2 font-display text-2xl font-black uppercase text-white">
                  Claim Your Crest
                </h2>
                <p className="mt-2 text-sm text-zinc-400">
                  Create an account to unlock 48 cyber avatars, climb from Bronze III to
                  Top-100 Conqueror, earn match badges, and complete daily XP missions.
                </p>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/signup">
                  <GlowButton size="md">Create Operative</GlowButton>
                </Link>
                <Link to="/login">
                  <GlowButton variant="ghost" size="md">
                    Sign In
                  </GlowButton>
                </Link>
              </div>
            </div>
          )}
        </AngularCard>

        {/* Big Hero FIND A MATCH */}
        <AngularCard
          variant="hero"
          className="lg:col-span-7"
          innerClassName="relative flex flex-col justify-between overflow-hidden p-6 sm:p-8"
        >
          <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-neon-green/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 left-1/3 h-56 w-56 rounded-full bg-neon-purple/20 blur-3xl" />

          <div className="relative">
            <div className="inline-flex items-center gap-2 border border-neon-green/40 bg-neon-green/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-neon-green">
              <span className="h-2 w-2 animate-pulse rounded-full bg-neon-green" />
              Live 1v1 Ranked Circuit
            </div>
            <h1 className="mt-4 font-display text-3xl font-black uppercase tracking-wide text-white sm:text-5xl">
              LOCK IN. OUTCODE.{' '}
              <span className="bg-gradient-to-r from-neon-green via-cyan-300 to-neon-purple bg-clip-text text-transparent">
                CONQUER.
              </span>
            </h1>
            <p className="mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">
              Real-time algorithmic 1v1 arenas. Solve shared problems under pressure, trigger
              First Blood, defend your streak, and ascend the global ranked ladder.
            </p>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center gap-3.5">
            <Link to="/lobby">
              <GlowButton size="lg">
                <Swords className="h-5 w-5" />
                Find a Match
              </GlowButton>
            </Link>
            <Link to="/practice">
              <GlowButton variant="purple" size="lg">
                <Code2 className="h-5 w-5" />
                Practice Arena
              </GlowButton>
            </Link>
            <Link to="/ranks">
              <GlowButton variant="ghost" size="md">
                <Shield className="h-4 w-4" />
                Tiers & Avatars
              </GlowButton>
            </Link>
          </div>
        </AngularCard>
      </div>

      {/* Daily Challenge Card */}
      {dailyInfo?.preview && (
        <AngularCard
          variant="hero"
          tierTheme={{
            border: 'rgba(0, 255, 136, 0.5)',
            glow: 'rgba(0, 255, 136, 0.28)',
            gradient: 'linear-gradient(125deg, rgba(6, 78, 59, 0.36), rgba(17, 17, 24, 0.95) 55%, rgba(88, 28, 135, 0.32))',
          }}
          innerClassName="p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="clip-blade inline-flex items-center gap-1.5 bg-neon-green px-2.5 py-0.5 font-display text-[10px] font-black uppercase tracking-widest text-obsidian">
                  <Calendar className="h-3 w-3" />
                  Daily Challenge · {dailyInfo.dateKey} IST
                </span>
                <ClassBadge
                  classId={dailyInfo.preview.class}
                  topics={dailyInfo.preview.topics}
                />
                <span
                  className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase ${
                    dailyInfo.preview.difficulty === 'hard'
                      ? 'text-rose-400'
                      : dailyInfo.preview.difficulty === 'medium'
                        ? 'text-amber-300'
                        : 'text-neon-green'
                  }`}
                >
                  {dailyInfo.preview.difficulty === 'hard'
                    ? '🔥🔥🔥'
                    : dailyInfo.preview.difficulty === 'medium'
                      ? '🔥🔥'
                      : '🔥'}{' '}
                  {dailyInfo.preview.difficulty}
                </span>
                <span
                  className="clip-angular-sm border border-white/10 bg-black/45 px-2 py-0.5 font-mono text-xs font-bold"
                  style={{ color: getProblemRatingTierColor(dailyInfo.preview.rating) }}
                >
                  ★ {dailyInfo.preview.rating}
                </span>
              </div>

              <h2 className="font-display text-xl font-black uppercase tracking-wide text-white sm:text-2xl">
                #{dailyInfo.preview.number} · {dailyInfo.preview.title}
              </h2>

              <div className="flex flex-wrap items-center gap-4 font-mono text-xs text-zinc-300">
                <span className="inline-flex items-center gap-1.5 text-cyan-300">
                  <Clock className="h-3.5 w-3.5" />
                  Resets in <strong>{formatCountdownHMS(countdownSec)}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  Daily Streak: <strong>{dailyInfo.streak?.current ?? 0}d</strong>
                  {(dailyInfo.streak?.freezes ?? 0) > 0 && (
                    <span className="ml-1 inline-flex items-center gap-0.5 text-sky-300">
                      <Snowflake className="h-3 w-3" />
                      {dailyInfo.streak.freezes}
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5 text-zinc-400">
                  <Users className="h-3.5 w-3.5 text-neon-purple" />
                  {dailyInfo.stats?.participants ?? 0} entered · {dailyInfo.stats?.solvers ?? 0} solved
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/daily/leaderboard">
                <GlowButton variant="ghost" size="md">
                  <Trophy className="h-4 w-4 text-amber-300" />
                  Leaderboard
                </GlowButton>
              </Link>
              <Link to="/daily">
                <GlowButton
                  variant={dailyInfo.attempt?.status === 'solved' ? 'purple' : 'green'}
                  size="lg"
                >
                  <Zap className="h-4 w-4" />
                  {dailyInfo.attempt?.status === 'solved'
                    ? 'Solved · View Result'
                    : dailyInfo.attempt?.status === 'started'
                      ? 'Continue Challenge'
                      : 'Start Challenge'}
                </GlowButton>
              </Link>
            </div>
          </div>
        </AngularCard>
      )}

      {/* 3 Tall Game Mode Cards */}
      <section className="space-y-4">
        <SectionHeader
          kicker="Choose Your Circuit"
          title="Ranked Battle Modes"
          accentColor="#00ff88"
          action={
            <Link to="/lobby" className="font-mono text-xs text-neon-green hover:underline">
              Open Full Lobby →
            </Link>
          }
        />
        <div className="grid gap-5 md:grid-cols-3">
          {MODES.map((m) => {
            const r = user?.ratings?.[m.id] ?? 1200;
            const mRank = getRankInfo(r, user?.conquerorRank);
            return (
              <AngularCard
                key={m.id}
                hoverable
                tierTheme={{
                  border: `${m.color}66`,
                  glow: m.glow,
                  gradient: m.gradient,
                }}
                innerClassName="flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="clip-blade px-3 py-1 font-display text-xs font-black text-obsidian"
                      style={{ backgroundColor: m.color }}
                    >
                      {m.time}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-white">{r}</span>
                      <RankCrest rating={r} size="xs" showPips />
                    </div>
                  </div>

                  <div className="my-3 rounded-lg border border-white/5 bg-black/30 px-3 py-2">
                    <ModeArt modeId={m.id} color={m.color} />
                  </div>

                  <h3 className="font-display text-2xl font-black uppercase tracking-wider text-white">
                    {m.name}
                  </h3>
                  <p className="mt-1 font-mono text-xs text-zinc-300">{m.problems}</p>
                  <p className="mt-2 text-xs text-zinc-400">{m.tagline}</p>
                </div>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span
                    className="font-hud text-xs font-bold uppercase"
                    style={{ color: mRank.theme.accentText }}
                  >
                    {mRank.label}
                  </span>
                  <GlowButton
                    size="sm"
                    onClick={() => navigate(`/lobby?requeue=${m.id}`)}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Queue
                  </GlowButton>
                </div>
              </AngularCard>
            );
          })}
        </div>
      </section>

      {/* Daily Missions */}
      {isAuthenticated && <DailyMissionsPanel />}

      {/* Recent Matches Strip + Top 5 Leaderboard Widget */}
      <div className="grid gap-6 lg:grid-cols-12">
        <AngularCard className="lg:col-span-6" innerClassName="p-5 sm:p-6">
          <SectionHeader
            kicker="Combat Log"
            title="Recent Matches"
            accentColor="#a855f7"
            action={
              <Link to="/profile" className="font-mono text-xs text-zinc-400 hover:text-white">
                Full History →
              </Link>
            }
          />
          <div className="mt-4 space-y-2.5">
            {!isAuthenticated ? (
              <p className="font-mono text-xs text-zinc-400">
                Sign in to track your recent duel records and rating gains.
              </p>
            ) : recentMatches.length === 0 ? (
              <p className="font-mono text-xs text-zinc-400">
                No matches played yet. Jump into a Blitz or Rapid match!
              </p>
            ) : (
              recentMatches.map((m) => {
                const stripColor =
                  m.outcome === 'victory'
                    ? 'border-l-neon-green'
                    : m.outcome === 'defeat'
                      ? 'border-l-rose-500'
                      : 'border-l-zinc-400';
                return (
                  <div
                    key={m._id}
                    className={`clip-angular-sm flex items-center justify-between border border-white/10 border-l-4 ${stripColor} bg-panel/80 px-3.5 py-2.5`}
                  >
                    <div>
                      <p className="font-hud text-xs font-bold uppercase text-white">
                        <span
                          className={
                            m.outcome === 'victory'
                              ? 'text-neon-green'
                              : m.outcome === 'defeat'
                                ? 'text-rose-400'
                                : 'text-zinc-300'
                          }
                        >
                          {m.outcome}
                        </span>{' '}
                        <span className="text-zinc-500">vs</span> {m.opponent.username}
                      </p>
                      <p className="font-mono text-[10px] text-zinc-400">
                        {m.timeControl.toUpperCase()} · {m.myScore} – {m.opponentScore}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold ${
                        m.ratingDelta > 0
                          ? 'text-neon-green'
                          : m.ratingDelta < 0
                            ? 'text-rose-400'
                            : 'text-zinc-400'
                      }`}
                    >
                      {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </AngularCard>

        <AngularCard className="lg:col-span-6" innerClassName="p-5 sm:p-6">
          <SectionHeader
            kicker="Rapid Apex"
            title="Top 5 Ladder"
            accentColor="#fde047"
            action={
              <Link to="/leaderboard" className="font-mono text-xs text-amber-300 hover:underline">
                Full Ladder →
              </Link>
            }
          />
          <div className="mt-4 space-y-2.5">
            {topLeaders.length === 0 ? (
              <p className="font-mono text-xs text-zinc-400">Loading top contenders...</p>
            ) : (
              topLeaders.map((p) => {
                const info = getRankInfo(p.rating, p.rank);
                return (
                  <Link
                    key={p._id}
                    to={`/u/${encodeURIComponent(p.username)}`}
                    className="clip-angular-sm flex items-center justify-between border border-white/10 bg-panel/80 px-3.5 py-2 transition hover:border-white/30"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 font-display text-sm font-black text-amber-300">
                        #{p.rank}
                      </span>
                      <Avatar
                        avatarId={p.avatarId || 'bronze-01'}
                        frameTier={p.frameTier || 'bronze'}
                        size="xs"
                      />
                      <div>
                        <p className="font-hud text-xs font-bold uppercase text-white">
                          {p.username}
                        </p>
                        <p
                          className="font-mono text-[10px]"
                          style={{ color: info.theme.accentText }}
                        >
                          {info.label}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-bold text-white">{p.rating}</span>
                      <RankCrest rating={p.rating} leaderboardRank={p.rank} size="xs" showPips={false} />
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </AngularCard>
      </div>

      {/* Logged-out Visitor Sections: How Ranking Works + FAQ */}
      {!isAuthenticated && (
        <div className="grid gap-6 lg:grid-cols-2">
          <AngularCard innerClassName="space-y-4 p-6">
            <SectionHeader kicker="Circuit Rules" title="How Ranking Works" accentColor="#00ff88" />
            <div className="space-y-3 text-xs leading-relaxed text-zinc-300">
              <p>
                <strong className="text-white">Independent Elo Per Format:</strong> Every operative starts at <span className="font-mono text-neon-green">1200 Elo</span> separately across Blitz (5m), Rapid (10m), and Classic (20m).
              </p>
              <p>
                <strong className="text-white">Placement & Scaling:</strong> K=40 accelerates your first 20 calibration duels, settling to K=24 below 2000 and K=16 at elite tiers.
              </p>
              <p>
                <strong className="text-white">8 Competitive Tiers:</strong> Ascend Bronze → Silver → Gold → Platinum → Diamond → Crown → Ace, and crack Top 100 global rating for <span className="text-amber-300 font-semibold">Conqueror</span>.
              </p>
            </div>
          </AngularCard>

          <AngularCard innerClassName="space-y-4 p-6">
            <SectionHeader kicker="Briefing" title="Frequently Asked Questions" accentColor="#a855f7" />
            <div className="space-y-3 text-xs text-zinc-300">
              <div>
                <p className="font-hud font-bold uppercase text-white">What languages can I code in?</p>
                <p className="mt-0.5 text-zinc-400">JavaScript (Node), Python 3, C++17, and Java — with LeetCode-style typed function signatures.</p>
              </div>
              <div>
                <p className="font-hud font-bold uppercase text-white">How are ties broken in a match?</p>
                <p className="mt-0.5 text-zinc-400">Higher score wins. Ties break first by earliest timestamp reaching that score, then fewer wrong submissions.</p>
              </div>
              <div>
                <p className="font-hud font-bold uppercase text-white">What if the Judge goes down mid-match?</p>
                <p className="mt-0.5 text-zinc-400">Our circuit breaker automatically voids affected matches with zero rating loss and pauses new ranked queues.</p>
              </div>
            </div>
          </AngularCard>
        </div>
      )}
    </div>
  );
}
