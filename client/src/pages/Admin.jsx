import { useCallback, useEffect, useState } from 'react';
import api from '../api/axios';
import AdminDailyTab from '../components/admin/AdminDailyTab';
import AdminOpsTab from '../components/admin/AdminOpsTab';
import AdminProblemsTab from '../components/admin/AdminProblemsTab';

export default function Admin() {
  const [activeTab, setActiveTab] = useState('matches');

  const [matches, setMatches] = useState([]);
  const [flaggedDaily, setFlaggedDaily] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(true);

  const [problemsCount, setProblemsCount] = useState(0);
  const [createProblemForDateKey, setCreateProblemForDateKey] = useState('');

  const [actionMsg, setActionMsg] = useState('');
  const [error, setError] = useState('');

  const loadMatches = useCallback(async (allFlag) => {
    setLoading(true);
    setError('');
    try {
      const [{ data }, { data: dailyRes }] = await Promise.all([
        api.get('/admin/matches', { params: allFlag ? { status: 'all' } : {} }),
        api.get('/admin/daily/flagged', { params: allFlag ? { status: 'all' } : {} }),
      ]);
      setMatches(data.matches || []);
      setFlaggedDaily(dailyRes.attempts || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load flagged matches');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'matches') {
      loadMatches(showAll);
    }
  }, [activeTab, loadMatches, showAll]);

  const handleAction = async (url, label) => {
    setActionMsg('');
    setError('');
    try {
      await api.post(url);
      setActionMsg(label);
      loadMatches(showAll);
    } catch (err) {
      setError(err.response?.data?.message || 'Admin action failed');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-red-400">
            Moderation & Bank Console
          </span>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
            Admin Panel
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Review flagged matches or manage the 120-problem bank and self-tests.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-border bg-panel p-1">
          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            className={`rounded-lg px-4 py-2 font-mono text-xs font-semibold transition ${
              activeTab === 'matches'
                ? 'bg-neon-purple text-white shadow-neon-purple'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Flagged Review
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('daily')}
            className={`rounded-lg px-4 py-2 font-mono text-xs font-semibold transition ${
              activeTab === 'daily'
                ? 'bg-amber-400 text-obsidian'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Daily Queue
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('problems')}
            className={`rounded-lg px-4 py-2 font-mono text-xs font-semibold transition ${
              activeTab === 'problems'
                ? 'bg-neon-green text-obsidian shadow-neon-green'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Problems {problemsCount > 0 ? `(${problemsCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ops')}
            className={`rounded-lg px-4 py-2 font-mono text-xs font-semibold transition ${
              activeTab === 'ops'
                ? 'bg-cyan-400 text-obsidian'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Reports & Ops
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="mb-4 rounded-xl border border-neon-green/40 bg-neon-green/10 px-4 py-3 font-mono text-xs text-neon-green">
          {actionMsg}
        </div>
      )}

      {error && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 font-mono text-xs text-red-300">
          {error}
        </div>
      )}

      {activeTab === 'matches' ? (
        <>
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="rounded-xl border border-border bg-panel px-4 py-2 font-mono text-xs font-semibold text-zinc-200 transition hover:border-neon-purple/50"
            >
              {showAll ? 'Show Under Review Only' : 'Show All Flagged History'}
            </button>
          </div>

          {loading ? (
            <div className="py-10 font-mono text-xs text-zinc-400">
              Loading flagged matches...
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface p-8 text-center font-mono text-sm text-zinc-500">
              No flagged matches found.
            </div>
          ) : (
            <div className="space-y-6">
              {matches.map((m) => (
                <div
                  key={m._id}
                  className="rounded-2xl border border-border bg-surface p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2.5 py-0.5 font-mono text-xs font-bold uppercase ${
                            m.status === 'under review'
                              ? 'bg-amber-500/15 text-amber-300'
                              : m.status === 'voided'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-neon-green/15 text-neon-green'
                          }`}
                        >
                          {m.status}
                        </span>
                        <span className="font-mono text-xs uppercase text-zinc-400">
                          {m.timeControl}
                        </span>
                        {m.similarityScore > 0 && (
                          <span className="font-mono text-xs text-neon-purple">
                            Similarity: {Math.round(m.similarityScore * 100)}%
                          </span>
                        )}
                      </div>
                      <div className="mt-2 text-sm font-semibold text-red-300">
                        {m.flagReason || 'Cleared'}
                      </div>
                      <div className="mt-1 font-mono text-xs text-zinc-500">
                        Match {m._id} • {new Date(m.createdAt).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {m.status === 'under review' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(`/admin/matches/${m._id}/clear`, 'Match cleared')
                          }
                          className="rounded-lg border border-neon-green/40 bg-neon-green/10 px-3.5 py-1.5 font-mono text-xs font-bold text-neon-green hover:bg-neon-green/20"
                        >
                          Clear
                        </button>
                      )}
                      {m.status !== 'voided' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              `/admin/matches/${m._id}/void`,
                              'Match voided & ratings rolled back'
                            )
                          }
                          className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3.5 py-1.5 font-mono text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                        >
                          Void & Rollback
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {m.players.map((p, idx) => {
                      const userId = p.user?._id || p.user;
                      const isBanned = Boolean(p.user?.isBanned);
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between rounded-xl border border-border bg-panel p-3.5"
                        >
                          <div>
                            <div className="font-bold text-white">
                              {p.username}{' '}
                              {isBanned && (
                                <span className="ml-1 rounded bg-red-500/20 px-1.5 py-0.5 font-mono text-[10px] text-red-300">
                                  BANNED
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-xs text-zinc-400">
                              Score: {p.score} • Elo: {p.ratingBefore} → {p.ratingAfter}
                            </div>
                          </div>
                          {userId && !isBanned && p.user?.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAction(
                                  `/admin/users/${userId}/ban`,
                                  `Banned user ${p.username}`
                                )
                              }
                              className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1 font-mono text-xs font-bold text-red-300 hover:bg-red-500/25"
                            >
                              Ban
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {m.antiCheatEvents?.length > 0 && (
                    <div className="mt-4">
                      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Anti-Cheat Events ({m.antiCheatEvents.length})
                      </h3>
                      <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-border bg-panel p-3 font-mono text-xs">
                        {m.antiCheatEvents.map((ev, i) => (
                          <div key={i} className="text-zinc-300">
                            <span className="text-zinc-500">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>{' '}
                            • <span className="text-white">{ev.username}</span> •{' '}
                            <span className="text-amber-300">{ev.type}</span>
                            {ev.durationMs ? ` (${Math.round(ev.durationMs / 1000)}s)` : ''}
                            {ev.length ? ` (${ev.length} chars)` : ''}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.submissions?.length > 0 && (
                    <div className="mt-4">
                      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Submitted Code ({m.submissions.length})
                      </h3>
                      <div className="mt-2 grid gap-3 lg:grid-cols-2">
                        {m.submissions.map((sub, sIdx) => {
                          const playerName =
                            m.players[sub.slot]?.username || `Slot ${sub.slot}`;
                          return (
                            <div
                              key={sIdx}
                              className="rounded-xl border border-border bg-panel p-3"
                            >
                              <div className="mb-2 flex items-center justify-between font-mono text-xs">
                                <span className="font-bold text-white">
                                  {playerName} ({sub.language})
                                </span>
                                <span
                                  className={
                                    sub.suspicionScore >= 60
                                      ? 'text-red-400'
                                      : sub.passed
                                        ? 'text-neon-green'
                                        : 'text-zinc-400'
                                  }
                                >
                                  {sub.passed ? 'Accepted' : 'Failed'} • Suspicion:{' '}
                                  {sub.suspicionScore}/100
                                </span>
                              </div>
                              {sub.suspicionReasons?.length > 0 && (
                                <div className="mb-2 font-mono text-[11px] text-amber-300">
                                  {sub.suspicionReasons.join(' | ')}
                                </div>
                              )}
                              <pre className="max-h-40 overflow-auto rounded-lg bg-obsidian p-2.5 font-mono text-[11px] text-zinc-300">
                                {sub.code}
                              </pre>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Flagged Daily Challenge Attempts */}
          <div className="mt-10 border-t border-border pt-6">
            <h2 className="mb-4 font-display text-lg font-bold uppercase text-white">
              Flagged Daily Challenge Attempts ({flaggedDaily.length})
            </h2>
            {flaggedDaily.length === 0 ? (
              <div className="rounded-2xl border border-border bg-surface p-6 text-center font-mono text-xs text-zinc-500">
                No flagged daily challenge entries.
              </div>
            ) : (
              <div className="space-y-4">
                {flaggedDaily.map((a) => (
                  <div
                    key={a._id}
                    className="rounded-2xl border border-border bg-surface p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-xs font-bold uppercase ${
                              a.reviewStatus === 'under review'
                                ? 'bg-amber-500/15 text-amber-300'
                                : a.reviewStatus === 'voided'
                                  ? 'bg-red-500/15 text-red-400'
                                  : 'bg-neon-green/15 text-neon-green'
                            }`}
                          >
                            {a.reviewStatus}
                          </span>
                          <span className="font-mono text-xs text-white">
                            {a.user?.username} • {a.dateKey} IST • {a.problem?.title}
                          </span>
                          {a.similarityScore > 0 && (
                            <span className="font-mono text-xs text-neon-purple">
                              Similarity: {Math.round(a.similarityScore * 100)}%
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 font-mono text-xs text-red-300">
                          {a.flagReason || 'Cleared'}
                        </div>
                      </div>

                      <div className="flex gap-2">
                        {a.reviewStatus === 'under review' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                `/admin/daily/flagged/${a._id}/clear`,
                                'Daily attempt cleared & restored to public leaderboard'
                              )
                            }
                            className="rounded-lg border border-neon-green/40 bg-neon-green/10 px-3 py-1.5 font-mono text-xs font-bold text-neon-green hover:bg-neon-green/20"
                          >
                            Clear
                          </button>
                        )}
                        {a.reviewStatus !== 'voided' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleAction(
                                `/admin/daily/flagged/${a._id}/void`,
                                'Daily attempt voided'
                              )
                            }
                            className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1.5 font-mono text-xs font-bold text-amber-300 hover:bg-amber-500/20"
                          >
                            Void
                          </button>
                        )}
                      </div>
                    </div>
                    {a.submittedCode && (
                      <pre className="mt-3 max-h-36 overflow-auto rounded-lg bg-obsidian p-2.5 font-mono text-[11px] text-zinc-300">
                        {a.submittedCode}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : activeTab === 'daily' ? (
        <AdminDailyTab
          setActionMsg={setActionMsg}
          setError={setError}
          onCreateProblemForDate={(dk) => {
            setCreateProblemForDateKey(dk);
            setActiveTab('problems');
          }}
        />
      ) : activeTab === 'ops' ? (
        <AdminOpsTab setActionMsg={setActionMsg} setError={setError} />
      ) : (
        <AdminProblemsTab
          createForDateKey={createProblemForDateKey}
          clearCreateForDateKey={() => setCreateProblemForDateKey('')}
          onProblemsCountChange={setProblemsCount}
          setActionMsg={setActionMsg}
          setError={setError}
        />
      )}
    </div>
  );
}
