import { formatSolveDuration } from '@config/istTime.js';
import { Calendar, Clock, Code2, Flame, Lock, ShieldAlert, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { socket } from '../api/socket';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import GlowButton from '../components/ui/GlowButton';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import { useAuth } from '../context/AuthContext';
import { getProblemRatingTierColor, getRankInfo } from '../utils/tiers';

const TABS = [
  { id: 'today', label: 'Today (IST)' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'This Week' },
  { id: 'streaks', label: 'All-Time Streaks' },
];

export default function DailyLeaderboard() {
  const { isAuthenticated } = useAuth();
  const [tab, setTab] = useState('today');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadBoard = useCallback(async (targetTab) => {
    setLoading(true);
    try {
      const { data: resData } = await api.get('/daily/leaderboard', {
        params: { tab: targetTab },
      });
      setData(resData);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard(tab);
  }, [loadBoard, tab]);

  useEffect(() => {
    const onLiveUpdate = () => {
      if (tab === 'today' || tab === 'week') {
        loadBoard(tab);
      }
    };
    socket.on('daily:leaderboard_update', onLiveUpdate);
    return () => socket.off('daily:leaderboard_update', onLiveUpdate);
  }, [loadBoard, tab]);

  const entries = data?.entries || [];
  const podium = entries.slice(0, 3);
  const myEntry = data?.myEntry || null;
  const isTimeTab = tab === 'today' || tab === 'yesterday';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          kicker="IST Ranked Speedboard"
          title="Daily Challenge Ladder"
          accentColor="#00ff88"
        />
        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'yesterday' && data?.dateKey && (
            <Link to={`/daily/${data.dateKey}`}>
              <GlowButton variant="purple" size="sm">
                <Code2 className="h-3.5 w-3.5" />
                Practice {data.dateKey}
              </GlowButton>
            </Link>
          )}
          <Link to="/daily">
            <GlowButton size="sm">
              <Calendar className="h-3.5 w-3.5" />
              Today&apos;s Challenge
            </GlowButton>
          </Link>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`clip-angular-sm border px-4 py-2 font-hud text-xs font-bold uppercase tracking-wider transition ${
                tab === t.id
                  ? 'border-neon-green bg-neon-green text-obsidian shadow-neon-green'
                  : 'border-white/10 bg-panel text-zinc-400 hover:border-white/25 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'week' && (
          <div className="font-mono text-[11px] text-zinc-400">
            Points: <strong className="text-amber-300">1st 100</strong> ·{' '}
            <strong className="text-zinc-200">2nd 70</strong> ·{' '}
            <strong className="text-orange-300">3rd 50</strong> · Top 10: 30 · Solve: 10
          </div>
        )}
      </div>

      {/* Challenge Context Header */}
      {isTimeTab && data?.challenge?.problem && (
        <AngularCard size="sm" innerClassName="flex flex-wrap items-center justify-between gap-4 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="clip-blade bg-neon-purple px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
              {data.dateKey} IST
            </span>
            <span className="font-display text-base font-bold text-white">
              {data.challenge.problem.title}
            </span>
            <span
              className="font-mono text-xs font-bold uppercase"
              style={{ color: getProblemRatingTierColor(data.challenge.problem.rating) }}
            >
              {data.challenge.problem.difficulty} · ★ {data.challenge.problem.rating}
            </span>
          </div>

          <div className="font-mono text-xs text-zinc-400">
            {data.viewerSolved ? (
              <span className="text-neon-green">Solved · Solution breakdown unlocked</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Solve {data.dateKey} to unlock other players&apos; language & attempt breakdown
              </span>
            )}
          </div>
        </AngularCard>
      )}

      {/* Top 3 Podium */}
      {!loading && podium.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          {podium.map((p) => {
            const info = getRankInfo(p.rating);
            const medalColors =
              p.rank === 1
                ? 'border-amber-400/60 bg-amber-400/10 text-amber-300'
                : p.rank === 2
                  ? 'border-slate-300/50 bg-slate-300/10 text-slate-200'
                  : 'border-orange-500/50 bg-orange-500/10 text-orange-300';
            return (
              <AngularCard key={p.userId} tierTheme={info.theme} innerClassName="p-5">
                <div className="flex items-center justify-between">
                  <span className={`clip-blade border px-2.5 py-0.5 font-display text-xs font-black ${medalColors}`}>
                    #{p.rank}
                  </span>
                  <RankCrest rating={p.rating} size="sm" showPips={false} />
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <Avatar avatarId={p.avatarId} frameTier={p.frameTier} size="md" />
                  <div className="min-w-0">
                    <Link
                      to={`/u/${encodeURIComponent(p.username)}`}
                      className="block truncate font-display text-base font-black uppercase text-white hover:text-neon-green"
                    >
                      {p.username}
                    </Link>
                    <p className="font-mono text-xs" style={{ color: info.theme.accentText }}>
                      {info.label} · {p.rating}
                    </p>
                  </div>
                </div>

                <div className="mt-4 border-t border-white/10 pt-3 font-mono text-sm font-bold text-neon-green">
                  {isTimeTab ? (
                    <div className="flex items-center justify-between">
                      <span>{formatSolveDuration(p.solveTimeMs)}</span>
                      <span className="text-xs text-zinc-400">
                        {p.spoilerLocked ? 'Locked' : `${p.wrongSubmissions} wrong · ${p.language}`}
                      </span>
                    </div>
                  ) : tab === 'week' ? (
                    <div className="flex items-center justify-between">
                      <span className="text-amber-300">{p.weeklyPoints} PTS</span>
                      <span className="text-xs text-zinc-400">{p.daysSolved} days solved</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Flame className="h-4 w-4" />
                        {p.currentStreak}d current
                      </span>
                      <span className="text-xs text-zinc-400">Best {p.bestStreak}d</span>
                    </div>
                  )}
                </div>
              </AngularCard>
            );
          })}
        </div>
      )}

      {/* Leaderboard Table */}
      <AngularCard innerClassName="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-mono text-xs text-zinc-400">
            Loading leaderboard...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center font-mono text-sm text-zinc-500">
            No ranked entries yet for this view. Be the first to solve!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-white/10 bg-panel/80 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Operative</th>
                  <th className="px-4 py-3">Crest</th>
                  {isTimeTab ? (
                    <>
                      <th className="px-4 py-3">Ranking Time</th>
                      <th className="px-4 py-3">Wrong (+30s)</th>
                      <th className="px-4 py-3">Language</th>
                    </>
                  ) : tab === 'week' ? (
                    <>
                      <th className="px-4 py-3">Week Points</th>
                      <th className="px-4 py-3">Days Solved</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-3">Current Streak</th>
                      <th className="px-4 py-3">Best Streak</th>
                      <th className="px-4 py-3">Total Daily Solves</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {entries.map((row) => {
                  const rInfo = getRankInfo(row.rating);
                  return (
                    <tr
                      key={row.userId}
                      className={row.isMe ? 'bg-neon-green/10' : 'hover:bg-white/[0.03]'}
                    >
                      <td className="px-4 py-3 font-display font-black text-white">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/u/${encodeURIComponent(row.username)}`}
                          className="flex items-center gap-2.5 hover:text-neon-green"
                        >
                          <Avatar avatarId={row.avatarId} frameTier={row.frameTier} size="xs" />
                          <span className="font-hud font-bold uppercase text-white">
                            {row.username}
                          </span>
                          {row.isMe && (
                            <span className="rounded bg-neon-green/20 px-1.5 py-0.5 text-[10px] text-neon-green">
                              YOU
                            </span>
                          )}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <RankCrest rating={row.rating} size="xs" showPips={false} />
                          <span style={{ color: rInfo.theme.accentText }}>{rInfo.label}</span>
                        </div>
                      </td>
                      {isTimeTab ? (
                        <>
                          <td className="px-4 py-3 font-bold text-neon-green">
                            <Clock className="mr-1 inline h-3 w-3" />
                            {formatSolveDuration(row.solveTimeMs)}
                          </td>
                          <td className="px-4 py-3 text-zinc-300">
                            {row.spoilerLocked ? (
                              <span className="inline-flex items-center gap-1 text-zinc-500">
                                <Lock className="h-3 w-3" /> Hidden
                              </span>
                            ) : (
                              row.wrongSubmissions
                            )}
                          </td>
                          <td className="px-4 py-3 uppercase text-zinc-300">
                            {row.spoilerLocked ? (
                              <span className="inline-flex items-center gap-1 text-zinc-500">
                                <Lock className="h-3 w-3" /> Hidden
                              </span>
                            ) : (
                              row.language
                            )}
                          </td>
                        </>
                      ) : tab === 'week' ? (
                        <>
                          <td className="px-4 py-3 font-bold text-amber-300">
                            <Trophy className="mr-1 inline h-3 w-3" />
                            {row.weeklyPoints} pts
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{row.daysSolved}</td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-3 font-bold text-amber-300">
                            <Flame className="mr-1 inline h-3 w-3" />
                            {row.currentStreak}d
                          </td>
                          <td className="px-4 py-3 text-zinc-300">{row.bestStreak}d</td>
                          <td className="px-4 py-3 text-neon-green">{row.totalDailySolved}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AngularCard>

      {/* Sticky My Rank Row */}
      {isAuthenticated && myEntry && (
        <div className="sticky bottom-16 z-30 md:bottom-4">
          <div className="clip-angular-sm flex flex-wrap items-center justify-between gap-4 border border-neon-green/50 bg-obsidian/95 px-5 py-3 shadow-neon-green backdrop-blur-xl">
            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="font-display text-base font-black text-neon-green">
                {myEntry.rank ? `YOUR RANK: #${myEntry.rank}` : 'YOUR ATTEMPT'}
              </span>
              {myEntry.reviewStatus === 'under review' && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-2 py-0.5 text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Under Review (hidden from Top 10)
                </span>
              )}
              <span className="text-white">{myEntry.username}</span>
            </div>
            <div className="font-mono text-xs font-bold text-neon-green">
              {isTimeTab
                ? `Ranking Time: ${formatSolveDuration(myEntry.solveTimeMs)} (${myEntry.wrongSubmissions ?? 0} wrong)`
                : tab === 'week'
                  ? `${myEntry.weeklyPoints} Weekly Pts (${myEntry.daysSolved} days)`
                  : `${myEntry.currentStreak}d Current · ${myEntry.bestStreak}d Best`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
