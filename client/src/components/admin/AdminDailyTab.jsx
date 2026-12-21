import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  GripVertical,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import { getProblemRatingTierColor } from '../../utils/tiers';

export default function AdminDailyTab({ setActionMsg, setError, onCreateProblemForDate }) {
  const [queueData, setQueueData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [problemPool, setProblemPool] = useState([]);
  const [problemSearch, setProblemSearch] = useState('');
  const [selectedProblemId, setSelectedProblemId] = useState('');
  const [targetDateKey, setTargetDateKey] = useState('');

  const [editingDateKey, setEditingDateKey] = useState(null);
  const [editProblemId, setEditProblemId] = useState('');

  const [replaceModalOpen, setReplaceModalOpen] = useState(false);
  const [replaceProblemId, setReplaceProblemId] = useState('');
  const [replaceReason, setReplaceReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [autofillCount, setAutofillCount] = useState(7);
  const [autofillPreview, setAutofillPreview] = useState(null);

  const [dragDateKey, setDragDateKey] = useState(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: qData }, { data: pData }] = await Promise.all([
        api.get('/admin/daily/queue'),
        api.get('/admin/problems', { params: { status: 'published' } }),
      ]);
      setQueueData(qData);
      const list = pData.problems || [];
      setProblemPool(list);
      if (list.length > 0) {
        setSelectedProblemId((prev) => prev || list[0]._id);
      }
      if (qData?.days?.length > 1) {
        const firstEmpty = qData.days.find((d) => !d.isToday && d.status === 'empty');
        setTargetDateKey((prev) => prev || firstEmpty?.dateKey || qData.days[1]?.dateKey || '');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load daily queue');
    } finally {
      setLoading(false);
    }
  }, [setError]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const filteredProblems = useMemo(() => {
    const q = problemSearch.trim().toLowerCase();
    if (!q) return problemPool;
    return problemPool.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.difficulty.toLowerCase().includes(q)
    );
  }, [problemPool, problemSearch]);

  const handleSchedule = async (appendNextFree = false) => {
    if (!selectedProblemId) return;
    setSubmitting(true);
    setError('');
    setActionMsg('');
    try {
      await api.post('/admin/daily', {
        problemId: selectedProblemId,
        dateKey: appendNextFree ? undefined : targetDateKey,
        appendNextFree,
      });
      setActionMsg(
        appendNextFree
          ? 'Problem appended to next free IST slot'
          : `Scheduled daily challenge for ${targetDateKey}`
      );
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to schedule problem');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateSlot = async (dateKey) => {
    if (!editProblemId) return;
    setSubmitting(true);
    setError('');
    setActionMsg('');
    try {
      await api.put(`/admin/daily/${dateKey}`, { problemId: editProblemId });
      setEditingDateKey(null);
      setActionMsg(`Updated ${dateKey}`);
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update slot');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveSlot = async (dateKey) => {
    setError('');
    setActionMsg('');
    try {
      await api.delete(`/admin/daily/${dateKey}`);
      setActionMsg(`Removed scheduled challenge for ${dateKey}`);
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove scheduled challenge');
    }
  };

  const reorderScheduledSlots = async (fromDateKey, toDateKey) => {
    if (!queueData?.days || fromDateKey === toDateKey) return;
    const scheduled = queueData.days.filter((d) => !d.isToday && d.status === 'scheduled' && d.problem);
    const fromIdx = scheduled.findIndex((d) => d.dateKey === fromDateKey);
    const toIdx = scheduled.findIndex((d) => d.dateKey === toDateKey);
    if (fromIdx === -1 || toIdx === -1) return;

    const problemsOrder = scheduled.map((s) => s.problem);
    const [moved] = problemsOrder.splice(fromIdx, 1);
    problemsOrder.splice(toIdx, 0, moved);

    const payloadItems = scheduled.map((slot, idx) => ({
      dateKey: slot.dateKey,
      problemId: problemsOrder[idx]._id,
    }));

    setError('');
    setActionMsg('');
    try {
      await api.post('/admin/daily/reorder', { items: payloadItems });
      setActionMsg('Reordered upcoming daily challenges');
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Reorder failed');
    }
  };

  const handleEmergencyReplace = async (e) => {
    e.preventDefault();
    if (!queueData?.todayKey || !replaceProblemId) return;
    setSubmitting(true);
    setError('');
    setActionMsg('');
    try {
      await api.post(`/admin/daily/${queueData.todayKey}/emergency-replace`, {
        problemId: replaceProblemId,
        reason: replaceReason,
      });
      setReplaceModalOpen(false);
      setReplaceReason('');
      setActionMsg(`Emergency replaced today's challenge (${queueData.todayKey})`);
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Emergency replacement failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewAutofill = async () => {
    setError('');
    setSubmitting(true);
    try {
      const { data } = await api.post('/admin/daily/autofill/preview', {
        count: Number(autofillCount) || 7,
      });
      setAutofillPreview(data.assignments || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to preview auto-fill');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmAutofill = async () => {
    if (!autofillPreview?.length) return;
    setSubmitting(true);
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/daily/autofill/confirm', {
        assignments: autofillPreview.map((a) => ({
          dateKey: a.dateKey,
          problemId: a.problem._id,
        })),
      });
      setAutofillPreview(null);
      setActionMsg(`Auto-filled ${data.scheduledCount} empty IST days`);
      await loadQueue();
    } catch (err) {
      setError(err.response?.data?.message || 'Auto-fill failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !queueData) {
    return <div className="py-10 font-mono text-xs text-zinc-400">Loading 60-day IST queue...</div>;
  }

  const days = queueData?.days || [];
  const scheduledFuture = days.filter((d) => !d.isToday && d.status === 'scheduled');

  return (
    <div className="space-y-6">
      {/* Warning Banners */}
      {queueData?.lowQueueWarning && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-500/10 px-4 py-3 font-mono text-xs text-amber-200">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300" />
            <strong>Low Queue Warning:</strong> Only {queueData.queuedUpcomingCount} upcoming days are
            scheduled (recommended minimum: {queueData.lowQueueThreshold} days).
          </span>
        </div>
      )}

      {queueData?.autoFillWarning && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/10 px-4 py-3 font-mono text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-300" />
          <span>{queueData.autoFillWarning}</span>
        </div>
      )}

      {/* Scheduler Form */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-black uppercase tracking-wider text-white">
            Schedule Problem into 60-Day IST Queue
          </h2>
          <button
            type="button"
            onClick={loadQueue}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-3 py-1.5 font-mono text-xs text-zinc-300 hover:border-neon-green/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-12">
          <div className="md:col-span-3">
            <label className="mb-1 block font-mono text-[11px] uppercase text-zinc-400">
              Search Problem
            </label>
            <input
              type="text"
              value={problemSearch}
              onChange={(e) => setProblemSearch(e.target.value)}
              placeholder="Title, slug, or difficulty..."
              className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white placeholder-zinc-500 outline-none focus:border-neon-green"
            />
          </div>

          <div className="md:col-span-4">
            <label className="mb-1 block font-mono text-[11px] uppercase text-zinc-400">
              Select Problem ({filteredProblems.length})
            </label>
            <select
              value={selectedProblemId}
              onChange={(e) => setSelectedProblemId(e.target.value)}
              className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-green"
            >
              {filteredProblems.map((p) => (
                <option key={p._id} value={p._id}>
                  [{p.difficulty.toUpperCase()} · {p.rating}] {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-mono text-[11px] uppercase text-zinc-400">
              IST Date
            </label>
            <select
              value={targetDateKey}
              onChange={(e) => setTargetDateKey(e.target.value)}
              className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-green"
            >
              {days
                .filter((d) => !d.isToday && d.status === 'empty')
                .map((d) => (
                  <option key={d.dateKey} value={d.dateKey}>
                    {d.dateKey} (Empty)
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-end gap-2 md:col-span-3">
            <button
              type="button"
              disabled={submitting || !targetDateKey}
              onClick={() => handleSchedule(false)}
              className="flex-1 rounded-xl bg-neon-green px-3 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110 disabled:opacity-50"
            >
              Assign Date
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSchedule(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-neon-purple/50 bg-neon-purple/15 px-3 py-2 font-mono text-xs font-bold text-purple-200 hover:bg-neon-purple/25 disabled:opacity-50"
              title="Append to earliest empty future date"
            >
              <Plus className="h-3.5 w-3.5" />
              Next Free
            </button>
          </div>
        </div>
      </div>

      {/* Upcoming 60 Days Calendar / Queue */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-black uppercase tracking-wider text-white">
              Next 60 Days IST Schedule
            </h2>
            <p className="font-mono text-[11px] text-zinc-400">
              Drag scheduled future rows to reorder dates. Empty days allow picking or creating a problem.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={autofillCount}
              onChange={(e) => setAutofillCount(Number(e.target.value))}
              className="rounded-lg border border-border bg-panel px-2 py-1 font-mono text-xs text-white"
            >
              <option value={7}>7 empty days</option>
              <option value={14}>14 empty days</option>
              <option value={30}>30 empty days</option>
            </select>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePreviewAutofill}
              className="rounded-lg border border-neon-purple/50 bg-neon-purple/15 px-3 py-1.5 font-mono text-xs font-bold text-purple-200 hover:bg-neon-purple/25"
            >
              Auto-fill empty days
            </button>
            <span className="font-mono text-xs text-zinc-400">
              Queued: <strong className="text-neon-green">{queueData?.queuedUpcomingCount || 0}</strong> / 60
            </span>
          </div>
        </div>

        <div className="max-h-[34rem] space-y-2 overflow-y-auto pr-1">
          {days.map((day) => {
            const isEmpty = day.status === 'empty';
            const isScheduled = !day.isToday && day.status === 'scheduled';
            const schedIdx = isScheduled
              ? scheduledFuture.findIndex((s) => s.dateKey === day.dateKey)
              : -1;

            return (
              <div
                key={day.dateKey}
                draggable={isScheduled}
                onDragStart={() => isScheduled && setDragDateKey(day.dateKey)}
                onDragOver={(e) => {
                  if (isScheduled) e.preventDefault();
                }}
                onDrop={() => {
                  if (isScheduled && dragDateKey) {
                    reorderScheduledSlots(dragDateKey, day.dateKey);
                    setDragDateKey(null);
                  }
                }}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-2.5 font-mono text-xs transition ${
                  day.isToday
                    ? 'border-neon-green/50 bg-neon-green/10'
                    : isEmpty
                      ? 'border-dashed border-amber-500/35 bg-amber-500/5'
                      : 'border-border bg-panel/75 hover:border-white/25'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  {isScheduled ? (
                    <GripVertical className="h-4 w-4 cursor-grab text-zinc-500" />
                  ) : day.isToday ? (
                    <Lock className="h-4 w-4 text-neon-green" />
                  ) : (
                    <Calendar className="h-4 w-4 text-amber-400/70" />
                  )}

                  <span className="w-24 font-bold text-white">{day.dateKey}</span>

                  {day.isToday && (
                    <span className="rounded bg-neon-green px-2 py-0.5 text-[10px] font-black uppercase text-obsidian">
                      LIVE ({day.source})
                    </span>
                  )}

                  {day.draftWarning && (
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                      ⚠ Unpublished Draft (will fallback)
                    </span>
                  )}

                  {isEmpty ? (
                    <span className="text-amber-300/80">Empty slot — will auto-fill if left blank</span>
                  ) : editingDateKey === day.dateKey ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={editProblemId}
                        onChange={(e) => setEditProblemId(e.target.value)}
                        className="rounded-lg border border-border bg-obsidian px-2.5 py-1 text-xs text-white"
                      >
                        {problemPool.map((p) => (
                          <option key={p._id} value={p._id}>
                            [{p.difficulty.toUpperCase()} · {p.rating}] {p.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleUpdateSlot(day.dateKey)}
                        className="rounded bg-neon-green px-2.5 py-1 font-bold text-obsidian"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingDateKey(null)}
                        className="rounded border border-border px-2 py-1 text-zinc-400"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-sans text-sm font-semibold text-white">
                        {day.problem?.title || 'Unknown Problem'}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          day.problem?.difficulty === 'hard'
                            ? 'bg-rose-500/15 text-rose-300'
                            : day.problem?.difficulty === 'medium'
                              ? 'bg-amber-400/15 text-amber-300'
                              : 'bg-neon-green/15 text-neon-green'
                        }`}
                      >
                        {day.problem?.difficulty}
                      </span>
                      <span
                        className="font-bold"
                        style={{ color: getProblemRatingTierColor(day.problem?.rating) }}
                      >
                        ★ {day.problem?.rating ?? 1200}
                      </span>
                      {day.isToday && day.stats && (
                        <span className="text-zinc-400">
                          • {day.stats.participants} entered / {day.stats.solvers} solved
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {day.isToday && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceProblemId(problemPool[0]?._id || '');
                        setReplaceModalOpen(true);
                      }}
                      className="rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25"
                    >
                      Emergency Replace Today
                    </button>
                  )}

                  {isEmpty && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTargetDateKey(day.dateKey)}
                        className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400/20"
                      >
                        Pick Existing
                      </button>
                      {onCreateProblemForDate && (
                        <button
                          type="button"
                          onClick={() => onCreateProblemForDate(day.dateKey)}
                          className="rounded-lg border border-neon-green/40 bg-neon-green/10 px-2.5 py-1 text-[11px] font-bold text-neon-green hover:bg-neon-green/20"
                        >
                          + Create New
                        </button>
                      )}
                    </div>
                  )}

                  {isScheduled && editingDateKey !== day.dateKey && (
                    <>
                      {schedIdx > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            reorderScheduledSlots(
                              day.dateKey,
                              scheduledFuture[schedIdx - 1].dateKey
                            )
                          }
                          title="Move earlier"
                          className="rounded border border-border p-1 text-zinc-400 hover:text-white"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {schedIdx >= 0 && schedIdx < scheduledFuture.length - 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            reorderScheduledSlots(
                              day.dateKey,
                              scheduledFuture[schedIdx + 1].dateKey
                            )
                          }
                          title="Move later"
                          className="rounded border border-border p-1 text-zinc-400 hover:text-white"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDateKey(day.dateKey);
                          setEditProblemId(day.problem?._id || '');
                        }}
                        className="rounded-lg border border-border bg-obsidian px-2.5 py-1 text-[11px] text-zinc-200 hover:border-neon-green"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(day.dateKey)}
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                        title="Remove scheduled day"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="font-display text-sm font-black uppercase tracking-wider text-white">
          Scheduling Audit Log
        </h2>
        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto font-mono text-xs">
          {(queueData?.auditLogs || []).length === 0 ? (
            <p className="text-zinc-500">No scheduling audit entries yet.</p>
          ) : (
            queueData.auditLogs.map((log) => (
              <div
                key={log._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/5 bg-panel/60 px-3 py-2"
              >
                <div>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-neon-purple">
                    {log.action}
                  </span>{' '}
                  <span className="text-white">{log.details}</span>
                  {log.reason && (
                    <span className="ml-2 text-amber-300">Reason: &quot;{log.reason}&quot;</span>
                  )}
                </div>
                <span className="text-[11px] text-zinc-500">
                  {log.performedBy?.username || 'System'} • {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Auto-fill Empty Days Preview Modal */}
      {autofillPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-neon-purple/50 bg-surface p-6 shadow-2xl">
            <h3 className="font-display text-lg font-black uppercase text-purple-200">
              Preview Auto-Fill ({autofillPreview.length} Empty Days)
            </h3>
            <p className="font-mono text-xs text-zinc-400">
              Assigns unused published problems matching the IST weekday rotation (Mon–Tue Easy, Wed–Thu Medium, Fri Hard, Sat–Sun Medium) with a 60-day no-reuse window.
            </p>
            <div className="max-h-72 space-y-1.5 overflow-y-auto font-mono text-xs">
              {autofillPreview.length === 0 ? (
                <p className="text-zinc-500">No eligible unused published problems or empty dates found.</p>
              ) : (
                autofillPreview.map((row) => (
                  <div
                    key={row.dateKey}
                    className="flex items-center justify-between rounded-xl border border-border bg-panel px-3 py-2"
                  >
                    <div>
                      <strong className="text-white">{row.dateKey}</strong>{' '}
                      <span className="text-zinc-500">({row.weekday} · target {row.targetDifficulty})</span>
                    </div>
                    <div className="text-right">
                      <span className="font-sans font-semibold text-neon-green">
                        {row.problem.title}
                      </span>{' '}
                      <span className="text-[11px] uppercase text-zinc-400">
                        ({row.problem.difficulty} · ★{row.problem.rating})
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAutofillPreview(null)}
                className="rounded-xl border border-border px-4 py-2 font-mono text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || autofillPreview.length === 0}
                onClick={handleConfirmAutofill}
                className="rounded-xl bg-neon-green px-4 py-2 font-mono text-xs font-bold text-obsidian disabled:opacity-50"
              >
                {submitting ? 'Scheduling...' : 'Confirm & Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Replace Modal */}
      {replaceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleEmergencyReplace}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-rose-500/50 bg-surface p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-black uppercase text-rose-300">
              Emergency Replace Today ({queueData?.todayKey})
            </h3>
            <p className="font-mono text-xs text-zinc-400">
              Existing attempts on today&apos;s current problem will be preserved in the database
              but excluded from the daily leaderboard. This action is permanently recorded in the audit log.
            </p>

            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-300">
                Replacement Problem
              </label>
              <select
                value={replaceProblemId}
                onChange={(e) => setReplaceProblemId(e.target.value)}
                required
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              >
                {problemPool.map((p) => (
                  <option key={p._id} value={p._id}>
                    [{p.difficulty.toUpperCase()} · {p.rating}] {p.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-300">
                Required Audit Reason (min 5 characters)
              </label>
              <textarea
                rows={3}
                value={replaceReason}
                onChange={(e) => setReplaceReason(e.target.value)}
                required
                minLength={5}
                placeholder="e.g., Broken judge constraint discovered in hidden case #6"
                className="w-full rounded-xl border border-border bg-panel p-3 font-mono text-xs text-white outline-none focus:border-rose-400"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplaceModalOpen(false)}
                className="rounded-xl border border-border px-4 py-2 font-mono text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || replaceReason.trim().length < 5}
                className="rounded-xl bg-rose-500 px-4 py-2 font-mono text-xs font-bold text-white hover:bg-rose-400 disabled:opacity-50"
              >
                {submitting ? 'Replacing...' : 'Confirm Replacement'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
