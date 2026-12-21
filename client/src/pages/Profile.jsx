import { CURRENT_SEASON, getLevelInfo, getSeasonDaysLeft } from '@config/progression.js';
import { Calendar, Flame, Settings, Share2, Shield, Swords, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import RatingChart from '../components/RatingChart';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import BadgeWall from '../components/ui/BadgeWall';
import ClassRadarChart from '../components/ui/ClassRadarChart';
import DailyStreakCalendar from '../components/ui/DailyStreakCalendar';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import StatChip from '../components/ui/StatChip';
import XPBar from '../components/ui/XPBar';
import { useAuth } from '../context/AuthContext';
import { getHighestRating, getRankInfo } from '../utils/tiers';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [history, setHistory] = useState([]);
  const [ratingHistory, setRatingHistory] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(true);

  useEffect(() => {
    refreshUser();
    api
      .get('/matches/me/history')
      .then((res) => setHistory(res.data.history || []))
      .catch(() => setHistory([]))
      .finally(() => setLoadingHistory(false));
  }, [refreshUser]);

  useEffect(() => {
    if (!user?.username) return;
    api
      .get(`/users/${encodeURIComponent(user.username)}`)
      .then((res) => setRatingHistory(res.data.ratingHistory || null))
      .catch(() => {});
  }, [user?.username]);

  if (!user) return null;

  const wins = user.wins ?? 0;
  const losses = user.losses ?? 0;
  const draws = user.draws ?? 0;
  const totalMatches = wins + losses + draws;
  const winRate = totalMatches > 0 ? `${Math.round((wins / totalMatches) * 100)}%` : '0%';
  const bestRating = getHighestRating(user.ratings);
  const peakRating = Math.max(bestRating, user.seasonBestRating ?? 1200);
  const mainRank = getRankInfo(bestRating, user.conquerorRank);
  const seasonPeakRank = getRankInfo(peakRating, user.conquerorRank);
  const lvInfo = getLevelInfo(user.xp ?? 0);

  const joinedDate = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : 'Just now';

  const modeCards = [
    { key: 'blitz', label: 'Blitz (5m)', value: user.ratings?.blitz ?? 1200 },
    { key: 'rapid', label: 'Rapid (10m)', value: user.ratings?.rapid ?? 1200 },
    { key: 'classic', label: 'Classic (20m)', value: user.ratings?.classic ?? 1200 },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Player Card Header */}
      <AngularCard
        variant="hero"
        tierTheme={mainRank.theme}
        innerClassName="p-6 sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex flex-wrap items-center gap-5">
            <Avatar
              avatarId={user.avatarId || 'bronze-01'}
              frameTier={user.frameTier || 'bronze'}
              level={lvInfo.level}
              size="xl"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-3xl font-black uppercase tracking-wide text-white">
                  {user.username}
                </h1>
                <span className="clip-angular-sm inline-flex items-center gap-1 border border-amber-400/40 bg-amber-400/10 px-2.5 py-0.5 font-mono text-xs font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  {user.loginStreak?.count ?? 1}d login streak
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-zinc-400">
                {user.email} · Joined {joinedDate}
              </p>

              <div className="mt-4 max-w-xs">
                <XPBar totalXp={user.xp ?? 0} />
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link to={`/u/${encodeURIComponent(user.username)}`}>
                  <GlowButton size="sm" variant="ghost">
                    <Share2 className="h-3.5 w-3.5" />
                    Public Card
                  </GlowButton>
                </Link>
                <Link to="/settings">
                  <GlowButton size="sm" variant="purple">
                    <Settings className="h-3.5 w-3.5" />
                    Customize Avatar & Frame
                  </GlowButton>
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            <RankCrest
              rating={bestRating}
              leaderboardRank={user.conquerorRank}
              size="lg"
              showLabel
              showProgress
            />
            <div className="clip-angular-sm flex items-center gap-2 border border-white/10 bg-black/35 px-3 py-1.5 font-mono text-xs">
              <Calendar className="h-3.5 w-3.5 text-neon-purple" />
              <span className="text-zinc-400">{CURRENT_SEASON.id} Peak:</span>
              <span className="font-bold" style={{ color: seasonPeakRank.theme.accentText }}>
                {seasonPeakRank.label}
              </span>
              <span className="text-zinc-500">({getSeasonDaysLeft()}d left)</span>
            </div>
          </div>
        </div>

        {/* Mode Rating Trio */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {modeCards.map((m) => {
            const rInfo = getRankInfo(m.value, user.conquerorRank);
            return (
              <AngularCard key={m.key} tierTheme={rInfo.theme} size="sm" innerClassName="p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                      {m.label}
                    </p>
                    <p className="mt-1 font-display text-2xl font-black text-white">{m.value}</p>
                    <p
                      className="font-hud text-xs font-bold uppercase"
                      style={{ color: rInfo.theme.accentText }}
                    >
                      {rInfo.label}
                    </p>
                  </div>
                  <RankCrest rating={m.value} leaderboardRank={user.conquerorRank} size="md" />
                </div>
              </AngularCard>
            );
          })}
        </div>

        {/* Stats Chips */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatChip label="Wins" value={wins} icon={Trophy} accentColor="#00ff88" />
          <StatChip label="Losses" value={losses} icon={Shield} accentColor="#fb7185" />
          <StatChip label="Win Streak" value={user.winStreak ?? 0} icon={Flame} accentColor="#fbbf24" />
          <StatChip label="Win Rate" value={winRate} icon={Swords} accentColor="#38bdf8" />
        </div>
      </AngularCard>

      {/* Daily Streak Calendar */}
      <DailyStreakCalendar />

      {/* Class Strengths Radar */}
      <AngularCard innerClassName="p-6">
        <SectionHeader
          kicker="DSA Mastery"
          title="7-Class Radar & Levels"
          accentColor="#00ff88"
        />
        <div className="mt-5">
          <ClassRadarChart classStats={user.classStats} />
        </div>
      </AngularCard>

      {/* Rating Progression Chart */}
      {ratingHistory && <RatingChart ratingHistory={ratingHistory} />}

      {/* Badge Wall */}
      <AngularCard innerClassName="p-6">
        <SectionHeader
          kicker="Service Medals"
          title="Achievement Badge Wall"
          accentColor="#fbbf24"
        />
        <div className="mt-4">
          <BadgeWall badges={user.badges} user={user} />
        </div>
      </AngularCard>

      {/* Match History with Victory/Defeat strips */}
      <AngularCard innerClassName="p-6">
        <SectionHeader
          kicker="Battle Ledger"
          title="Match History"
          accentColor="#a855f7"
        />
        {loadingHistory ? (
          <p className="mt-4 font-mono text-xs text-zinc-400">Loading match history...</p>
        ) : history.length === 0 ? (
          <p className="mt-4 text-sm text-zinc-400">
            No matches played yet. Enter the Lobby to start your climb!
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {history.map((m) => {
              const stripClass =
                m.outcome === 'victory'
                  ? 'border-l-neon-green'
                  : m.outcome === 'defeat'
                    ? 'border-l-rose-500'
                    : 'border-l-zinc-400';
              return (
                <div
                  key={m._id}
                  className={`clip-angular-sm flex flex-wrap items-center justify-between gap-4 border border-white/10 border-l-4 ${stripClass} bg-panel/80 px-4 py-3`}
                >
                  <div className="flex items-center gap-4">
                    <span
                      className={`w-16 font-display text-xs font-black uppercase ${
                        m.outcome === 'victory'
                          ? 'text-neon-green'
                          : m.outcome === 'defeat'
                            ? 'text-rose-400'
                            : 'text-zinc-300'
                      }`}
                    >
                      {m.outcome}
                    </span>
                    <div>
                      <p className="font-hud text-sm font-bold text-white">
                        vs{' '}
                        {m.opponent.isBot ? (
                          <span>{m.opponent.username} (Bot)</span>
                        ) : (
                          <Link
                            to={`/u/${encodeURIComponent(m.opponent.username)}`}
                            className="hover:text-neon-green hover:underline"
                          >
                            {m.opponent.username}
                          </Link>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {m.timeControl.toUpperCase()} · {m.isRated ? 'Ranked' : 'Unrated'} · Score{' '}
                        {m.myScore} - {m.opponentScore}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono text-xs">
                    {m.isRated ? (
                      <p
                        className={`font-bold ${
                          m.ratingDelta > 0
                            ? 'text-neon-green'
                            : m.ratingDelta < 0
                              ? 'text-rose-400'
                              : 'text-zinc-400'
                        }`}
                      >
                        {m.ratingBefore} → {m.ratingAfter} (
                        {m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta})
                      </p>
                    ) : (
                      <p className="text-zinc-500">Unrated</p>
                    )}
                    <p className="text-[10px] text-zinc-500">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AngularCard>
    </div>
  );
}
