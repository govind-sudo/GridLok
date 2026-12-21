import { RANK_TIERS, getRankInfo } from '@config/ranks.js';
import { Crown, Flame, Medal, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import AngularCard from '../components/ui/AngularCard';
import Avatar from '../components/ui/Avatar';
import RankCrest from '../components/ui/RankCrest';
import SectionHeader from '../components/ui/SectionHeader';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { id: 'blitz', label: 'Blitz (5m)' },
  { id: 'rapid', label: 'Rapid (10m)' },
  { id: 'classic', label: 'Classic (20m)' },
];

export default function Leaderboard() {
  const { user } = useAuth();
  const [timeControl, setTimeControl] = useState('rapid');
  const [tierFilter, setTierFilter] = useState('');
  const [leaders, setLeaders] = useState([]);
  const [myRank, setMyRank] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    api
      .get('/leaderboard', {
        params: { timeControl, ...(tierFilter ? { tier: tierFilter } : {}) },
      })
      .then((res) => {
        if (!cancelled) {
          setLeaders(res.data.leaders || []);
          setMyRank(res.data.myRank || null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Failed to load leaderboard');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [timeControl, tierFilter]);

  // Podium uses top 3 when unfiltered or top 3 of current view
  const top3 = !tierFilter ? leaders.slice(0, 3) : [];
  const podiumOrder =
    top3.length === 3
      ? [
          { row: top3[1], place: 2, height: 'md:mt-6', icon: Medal, ring: '#cbd5e1' },
          { row: top3[0], place: 1, height: 'md:mt-0', icon: Crown, ring: '#fde047' },
          { row: top3[2], place: 3, height: 'md:mt-10', icon: Trophy, ring: '#cd7f32' },
        ]
      : top3.map((row, idx) => ({
          row,
          place: idx + 1,
          height: '',
          icon: idx === 0 ? Crown : idx === 1 ? Medal : Trophy,
          ring: idx === 0 ? '#fde047' : idx === 1 ? '#cbd5e1' : '#cd7f32',
        }));

  const tableRows = !tierFilter ? leaders.slice(top3.length) : leaders;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          kicker="Season 01 Circuit"
          title="Ranked Leaderboard"
          accentColor="#fde047"
        />

        <div className="clip-angular-sm flex border border-white/10 bg-panel p-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTimeControl(tab.id)}
              className={`clip-angular-sm px-4 py-1.5 font-hud text-xs font-bold uppercase transition ${
                timeControl === tab.id
                  ? 'bg-neon-green text-obsidian shadow-neon-green'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter by Tier */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setTierFilter('')}
          className={`clip-angular-sm px-3 py-1 font-mono text-xs font-bold uppercase transition ${
            tierFilter === ''
              ? 'bg-white text-obsidian'
              : 'border border-white/10 bg-panel text-zinc-400 hover:text-white'
          }`}
        >
          All Tiers
        </button>
        {[...RANK_TIERS].reverse().map((tier) => (
          <button
            key={tier.id}
            type="button"
            onClick={() => setTierFilter(tier.id)}
            className={`clip-angular-sm border px-3 py-1 font-mono text-xs font-bold uppercase transition ${
              tierFilter === tier.id ? 'text-obsidian' : 'bg-panel/70 text-zinc-300 hover:text-white'
            }`}
            style={{
              borderColor: tierFilter === tier.id ? tier.theme.primary : 'rgba(255,255,255,0.1)',
              backgroundColor: tierFilter === tier.id ? tier.theme.primary : undefined,
            }}
          >
            {tier.name}
          </button>
        ))}
      </div>

      {error ? (
        <div className="clip-angular-sm border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-300">
          {error}
        </div>
      ) : loading ? (
        <div className="font-mono text-xs text-zinc-400">Loading standings...</div>
      ) : (
        <>
          {/* Top 3 Esports Podium */}
          {podiumOrder.length > 0 && (
            <div className={`grid gap-4 ${podiumOrder.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
              {podiumOrder.map(({ row, place, height, icon: PlaceIcon, ring }) => {
                const info = getRankInfo(row.rating, row.rank);
                return (
                  <AngularCard
                    key={row._id}
                    hoverable
                    tierTheme={info.theme}
                    className={height}
                    innerClassName="relative flex flex-col items-center p-6 text-center"
                  >
                    <span
                      className="clip-blade inline-flex items-center gap-1.5 px-3 py-0.5 font-display text-xs font-black text-obsidian"
                      style={{ backgroundColor: ring }}
                    >
                      <PlaceIcon className="h-3.5 w-3.5" />
                      RANK #{place}
                    </span>

                    <div className="mt-4">
                      <Avatar
                        avatarId={row.avatarId || 'bronze-01'}
                        frameTier={row.frameTier || 'bronze'}
                        size={place === 1 ? 'xl' : 'lg'}
                      />
                    </div>

                    <Link
                      to={`/u/${encodeURIComponent(row.username)}`}
                      className="mt-3 font-display text-xl font-black uppercase tracking-wide text-white hover:text-neon-green"
                    >
                      {row.username}
                    </Link>

                    <div className="mt-1 flex items-center gap-2">
                      <RankCrest rating={row.rating} leaderboardRank={row.rank} size="sm" />
                      <span
                        className="font-hud text-xs font-bold uppercase"
                        style={{ color: info.theme.accentText }}
                      >
                        {info.label}
                      </span>
                    </div>

                    <div className="mt-4 grid w-full grid-cols-3 gap-2 border-t border-white/10 pt-3 font-mono text-xs">
                      <div>
                        <p className="text-[10px] text-zinc-500">ELO</p>
                        <p className="font-bold text-white">{row.rating}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500">WIN RATE</p>
                        <p className="font-bold text-neon-green">{row.winRate}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-zinc-500">STREAK</p>
                        <p className="font-bold text-amber-300">{row.winStreak}🔥</p>
                      </div>
                    </div>
                  </AngularCard>
                );
              })}
            </div>
          )}

          {/* Ranked List */}
          <AngularCard innerClassName="overflow-hidden">
            {tableRows.length === 0 && podiumOrder.length === 0 ? (
              <div className="px-6 py-10 text-center font-mono text-xs text-zinc-400">
                No players match this tier filter yet.
              </div>
            ) : tableRows.length === 0 ? null : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-panel/80 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    <tr>
                      <th className="px-5 py-3.5">Rank</th>
                      <th className="px-5 py-3.5">Operative</th>
                      <th className="px-5 py-3.5">Tier</th>
                      <th className="px-5 py-3.5 text-right">Rating</th>
                      <th className="px-5 py-3.5 text-right">W / L</th>
                      <th className="px-5 py-3.5 text-right">Win Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {tableRows.map((row) => {
                      const info = getRankInfo(row.rating, row.rank);
                      const isMe = user && String(row._id) === String(user.id);
                      return (
                        <tr
                          key={row._id}
                          className={`transition hover:bg-white/5 ${isMe ? 'bg-neon-green/10' : ''}`}
                        >
                          <td className="px-5 py-3.5 font-display text-sm font-black text-zinc-300">
                            #{row.rank}
                          </td>
                          <td className="px-5 py-3.5">
                            <Link
                              to={`/u/${encodeURIComponent(row.username)}`}
                              className="flex items-center gap-3 font-hud text-sm font-bold uppercase text-white hover:text-neon-green"
                            >
                              <Avatar
                                avatarId={row.avatarId || 'bronze-01'}
                                frameTier={row.frameTier || 'bronze'}
                                size="xs"
                              />
                              <span>{row.username}</span>
                              {row.winStreak >= 3 && (
                                <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-amber-300">
                                  <Flame className="h-3 w-3" />
                                  {row.winStreak}
                                </span>
                              )}
                            </Link>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <RankCrest rating={row.rating} leaderboardRank={row.rank} size="xs" />
                              <span
                                className="font-mono text-xs font-bold"
                                style={{ color: info.theme.accentText }}
                              >
                                {info.label}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-right font-display text-sm font-black text-white">
                            {row.rating}
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono text-xs text-zinc-400">
                            {row.wins}W - {row.losses}L
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono text-xs font-bold text-neon-green">
                            {row.winRate}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AngularCard>

          {/* Sticky My Rank Bar */}
          {myRank && (
            <div className="sticky bottom-16 z-30 md:bottom-3">
              <AngularCard
                tierTheme={getRankInfo(myRank.rating, myRank.rank).theme}
                size="sm"
                innerClassName="flex flex-wrap items-center justify-between gap-4 px-5 py-3"
              >
                <div className="flex items-center gap-3">
                  <span className="clip-blade bg-neon-green px-2.5 py-0.5 font-display text-xs font-black text-obsidian">
                    YOUR RANK #{myRank.rank}
                  </span>
                  <Avatar
                    avatarId={myRank.avatarId || 'bronze-01'}
                    frameTier={myRank.frameTier || 'bronze'}
                    size="xs"
                  />
                  <span className="font-hud text-sm font-bold uppercase text-white">
                    {myRank.username}
                  </span>
                  <RankCrest rating={myRank.rating} leaderboardRank={myRank.rank} size="xs" showLabel />
                </div>
                <div className="flex items-center gap-5 font-mono text-xs">
                  <span className="font-display text-base font-black text-white">{myRank.rating} Elo</span>
                  <span className="text-zinc-300">{myRank.wins}W - {myRank.losses}L</span>
                  <span className="font-bold text-neon-green">{myRank.winRate}</span>
                </div>
              </AngularCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
