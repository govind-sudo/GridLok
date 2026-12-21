import { getLevelInfo } from '@config/progression.js';
import { Flame, Flag, Shield, Swords, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios';
import RatingChart from '../components/RatingChart';
import ReportModal from '../components/ReportModal';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import BadgeWall from '../components/ui/BadgeWall';
import ClassRadarChart from '../components/ui/ClassRadarChart';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import StatChip from '../components/ui/StatChip';
import { getHighestRating, getRankInfo } from '../utils/tiers';

export default function PublicProfile() {
  const { username } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .get(`/users/${encodeURIComponent(username)}`)
      .then((res) => {
        if (!cancelled) setData(res.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Player not found');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [username]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 font-mono text-sm text-zinc-400">
        Loading operative telemetry...
      </div>
    );
  }

  if (error || !data?.profile) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <AngularCard innerClassName="p-8">
          <h1 className="font-display text-2xl font-black uppercase text-white">Player Not Found</h1>
          <p className="mt-2 text-sm text-zinc-400">{error}</p>
          <Link to="/leaderboard" className="mt-6 inline-block">
            <GlowButton size="md">Back to Leaderboard</GlowButton>
          </Link>
        </AngularCard>
      </div>
    );
  }

  const { profile, ratingHistory, recentMatches } = data;
  const bestRating = getHighestRating(profile.ratings);
  const mainRank = getRankInfo(bestRating, profile.conquerorRank);
  const lvInfo = getLevelInfo(profile.xp ?? 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <AngularCard variant="hero" tierTheme={mainRank.theme} innerClassName="p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <Avatar
              avatarId={profile.avatarId || 'bronze-01'}
              frameTier={profile.frameTier || 'bronze'}
              level={lvInfo.level}
              size="xl"
            />
            <div>
              <div className="flex items-center gap-3">
                <h1 className="font-display text-3xl font-black uppercase tracking-wide text-white">
                  {profile.username}
                </h1>
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="inline-flex items-center gap-1 rounded border border-white/10 bg-panel px-2.5 py-1 font-mono text-[10px] text-zinc-400 transition hover:border-rose-500/50 hover:text-rose-300"
                >
                  <Flag className="h-3 w-3" /> Report
                </button>
              </div>
              <p className="mt-1 font-mono text-xs text-zinc-400">
                Joined{' '}
                {new Date(profile.createdAt).toLocaleDateString('en-US', {
                  month: 'short',
                  year: 'numeric',
                })}{' '}
                · {profile.seasonId || 'S1'} Best:{' '}
                {getRankInfo(profile.seasonBestRating || bestRating).label}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatChip label="Wins" value={profile.wins} icon={Trophy} accentColor="#00ff88" />
                <StatChip label="Losses" value={profile.losses} icon={Shield} accentColor="#fb7185" />
                <StatChip label="Win Rate" value={profile.winRate} icon={Swords} accentColor="#38bdf8" />
                <StatChip label="Streak" value={profile.winStreak} icon={Flame} accentColor="#fbbf24" />
              </div>
            </div>
          </div>

          <RankCrest
            rating={bestRating}
            leaderboardRank={profile.conquerorRank}
            size="lg"
            showLabel
            showProgress
          />
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {['blitz', 'rapid', 'classic'].map((tc) => {
            const val = profile.ratings?.[tc] ?? 1200;
            const info = getRankInfo(val, profile.conquerorRank);
            return (
              <AngularCard key={tc} tierTheme={info.theme} size="sm" innerClassName="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-mono text-xs uppercase text-zinc-400">{tc}</p>
                    <p className="mt-1 font-display text-2xl font-black text-white">{val}</p>
                    <p className="font-hud text-xs font-bold uppercase" style={{ color: info.theme.accentText }}>
                      {info.label}
                    </p>
                  </div>
                  <RankCrest rating={val} leaderboardRank={profile.conquerorRank} size="md" />
                </div>
              </AngularCard>
            );
          })}
        </div>
      </AngularCard>

      <AngularCard innerClassName="p-6">
        <SectionHeader kicker="DSA Mastery" title="7-Class Radar" accentColor="#00ff88" />
        <div className="mt-5">
          <ClassRadarChart classStats={profile.classStats} />
        </div>
      </AngularCard>

      <RatingChart ratingHistory={ratingHistory} />

      <AngularCard innerClassName="p-6">
        <SectionHeader kicker="Medals" title="Badges" accentColor="#fbbf24" />
        <div className="mt-4">
          <BadgeWall badges={profile.badges} user={profile} />
        </div>
      </AngularCard>

      <AngularCard innerClassName="p-6">
        <SectionHeader kicker="History" title="Recent Matches" accentColor="#a855f7" />
        {recentMatches.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No completed matches yet.</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {recentMatches.map((m) => {
              const stripClass =
                m.outcome === 'victory'
                  ? 'border-l-neon-green'
                  : m.outcome === 'defeat'
                    ? 'border-l-rose-500'
                    : 'border-l-zinc-400';
              return (
                <div
                  key={m._id}
                  className={`clip-angular-sm flex items-center justify-between border border-white/10 border-l-4 ${stripClass} bg-panel/80 px-4 py-3`}
                >
                  <div className="flex items-center gap-3">
                    <Avatar
                      avatarId={m.opponent?.avatarId || 'bronze-01'}
                      frameTier={m.opponent?.frameTier || 'bronze'}
                      size="xs"
                    />
                    <div>
                      <p className="font-hud text-sm font-bold text-white">
                        <span
                          className={
                            m.outcome === 'victory'
                              ? 'text-neon-green uppercase'
                              : m.outcome === 'defeat'
                                ? 'text-rose-400 uppercase'
                                : 'text-zinc-300 uppercase'
                          }
                        >
                          {m.outcome}
                        </span>{' '}
                        vs{' '}
                        {m.opponent.isBot ? (
                          m.opponent.username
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
                        {m.timeControl.toUpperCase()} · Score {m.myScore} - {m.opponentScore}
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs">
                    {m.isRated ? (
                      <span className={m.ratingDelta >= 0 ? 'text-neon-green font-bold' : 'text-rose-400 font-bold'}>
                        {m.ratingBefore} → {m.ratingAfter} ({m.ratingDelta >= 0 ? `+${m.ratingDelta}` : m.ratingDelta})
                      </span>
                    ) : (
                      <span className="text-zinc-500">Unrated</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AngularCard>
      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        type="player"
        targetUserId={profile._id}
        targetLabel={profile.username}
      />
    </div>
  );
}
