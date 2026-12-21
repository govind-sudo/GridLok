import { PROBLEM_CLASSES } from '@config/progression.js';
import {
  CheckSquare,
  Download,
  Edit3,
  FileUp,
  History,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api from '../../api/axios';
import { getProblemRatingTierColor } from '../../utils/tiers';
import AdminBulkImport from './AdminBulkImport';
import AdminProblemForm from './AdminProblemForm';

export default function AdminProblemsTab({
  createForDateKey = '',
  clearCreateForDateKey,
  onProblemsCountChange,
  setActionMsg,
  setError,
}) {
  const [subView, setSubView] = useState(createForDateKey ? 'editor' : 'list'); // list | editor | import
  const [editingProblemId, setEditingProblemId] = useState(null);
  const [defaultNextFreeDate, setDefaultNextFreeDate] = useState('');

  const [problems, setProblems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [diffFilter, setDiffFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedIds, setSelectedIds] = useState([]);
  const [selfTestResults, setSelfTestResults] = useState({});
  const [testingId, setTestingId] = useState(null);

  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);

  const [replaceDisableModal, setReplaceDisableModal] = useState(null);
  const [replacementProblemId, setReplacementProblemId] = useState('');

  useEffect(() => {
    if (createForDateKey) {
      setEditingProblemId(null);
      setSubView('editor');
    }
  }, [createForDateKey]);

  const loadProblems = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data }, queueRes] = await Promise.all([
        api.get('/admin/problems', {
          params: {
            difficulty: diffFilter || undefined,
            cls: classFilter || undefined,
            topic: topicFilter || undefined,
            status: statusFilter,
            search: searchQuery || undefined,
          },
        }),
        api.get('/admin/daily/queue').catch(() => null),
      ]);
      const list = data.problems || [];
      setProblems(list);
      onProblemsCountChange?.(list.length);
      const firstEmpty = queueRes?.data?.days?.find((d) => !d.isToday && d.status === 'empty');
      setDefaultNextFreeDate(firstEmpty?.dateKey || '');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load problems');
    } finally {
      setLoading(false);
    }
  }, [classFilter, diffFilter, onProblemsCountChange, searchQuery, setError, statusFilter, topicFilter]);

  useEffect(() => {
    if (subView === 'list') {
      loadProblems();
    }
  }, [loadProblems, subView]);

  const loadAuditLogs = async () => {
    try {
      const { data } = await api.get('/admin/problems/audit-logs');
      setAuditLogs(data.logs || []);
      setShowAuditLogs(true);
    } catch {
      setError('Failed to load problem audit logs');
    }
  };

  const handleSelfTest = async (prob) => {
    setTestingId(prob._id);
    setError('');
    try {
      const { data } = await api.post(`/admin/problems/${prob._id}/self-test`);
      setSelfTestResults((prev) => ({ ...prev, [prob._id]: data }));
      setProblems((prev) =>
        prev.map((p) => (p._id === prob._id ? { ...p, selfTestPassed: Boolean(data.passed) } : p))
      );
    } catch (err) {
      setSelfTestResults((prev) => ({
        ...prev,
        [prob._id]: {
          passed: false,
          status: err.response?.data?.message || 'error',
          passedCount: 0,
          totalCount: prob.testCaseCount,
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleDisable = async (prob, repId = '') => {
    setError('');
    setActionMsg('');
    try {
      await api.post(`/admin/problems/${prob._id}/disable`, {
        replacementProblemId: repId || undefined,
      });
      setReplaceDisableModal(null);
      setActionMsg(`Disabled "${prob.title}"`);
      await loadProblems();
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409 && d?.requiresReplacement) {
        const candidates = problems.filter((p) => p.status === 'published' && p._id !== prob._id);
        setReplacementProblemId(candidates[0]?._id || '');
        setReplaceDisableModal({ problem: prob, scheduledDates: d.scheduledDates || [] });
      } else {
        setError(d?.message || 'Failed to disable problem');
      }
    }
  };

  const handleEnable = async (prob) => {
    setError('');
    setActionMsg('');
    try {
      await api.post(`/admin/problems/${prob._id}/enable`);
      setActionMsg(`Enabled "${prob.title}"`);
      await loadProblems();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to enable problem');
    }
  };

  const handleDeleteDraft = async (prob) => {
    setError('');
    setActionMsg('');
    try {
      await api.delete(`/admin/problems/${prob._id}`);
      setActionMsg(`Deleted draft "${prob.title}"`);
      await loadProblems();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete draft');
    }
  };

  const handleBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    setError('');
    setActionMsg('');
    try {
      const { data } = await api.post('/admin/problems/bulk-action', {
        action,
        ids: selectedIds,
      });
      const okCount = (data.results || []).filter((r) => r.ok).length;
      const failMsgs = (data.results || [])
        .filter((r) => !r.ok)
        .map((r) => `${r.title || r.id}: ${r.message}`);
      setActionMsg(`Bulk ${action}: ${okCount}/${selectedIds.length} succeeded`);
      if (failMsgs.length > 0) setError(failMsgs.slice(0, 3).join(' | '));
      setSelectedIds([]);
      await loadProblems();
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk action failed');
    }
  };

  const handleExportAll = async () => {
    setError('');
    try {
      const { data } = await api.get('/admin/problems/export');
      const blob = new Blob([JSON.stringify(data.problems || [], null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gridlok-problems-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setActionMsg(`Exported ${(data.problems || []).length} problems to JSON`);
    } catch {
      setError('Failed to export problems');
    }
  };

  if (subView === 'editor') {
    return (
      <AdminProblemForm
        problemId={editingProblemId}
        lockedDateKey={createForDateKey}
        defaultNextFreeDate={defaultNextFreeDate}
        onBack={() => {
          clearCreateForDateKey?.();
          setEditingProblemId(null);
          setSubView('list');
        }}
        onSaved={loadProblems}
        setActionMsg={setActionMsg}
        setError={setError}
      />
    );
  }

  if (subView === 'import') {
    return (
      <AdminBulkImport
        onBack={() => setSubView('list')}
        onComplete={loadProblems}
        setActionMsg={setActionMsg}
        setError={setError}
      />
    );
  }

  const allSelected = problems.length > 0 && selectedIds.length === problems.length;

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              clearCreateForDateKey?.();
              setEditingProblemId(null);
              setSubView('editor');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neon-green px-4 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110"
          >
            <Plus className="h-4 w-4" />
            New Problem
          </button>
          <button
            type="button"
            onClick={() => setSubView('import')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neon-purple/50 bg-neon-purple/15 px-3.5 py-2 font-mono text-xs font-bold text-purple-200 hover:bg-neon-purple/25"
          >
            <FileUp className="h-3.5 w-3.5" />
            Bulk Import
          </button>
          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-panel px-3.5 py-2 font-mono text-xs text-zinc-200 hover:border-white/30"
          >
            <Download className="h-3.5 w-3.5" />
            Export All
          </button>
          <button
            type="button"
            onClick={loadAuditLogs}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-panel px-3.5 py-2 font-mono text-xs text-zinc-300 hover:border-white/30"
          >
            <History className="h-3.5 w-3.5" />
            Audit Log
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neon-green/40 bg-neon-green/10 px-3 py-1.5 font-mono text-xs">
            <span className="font-bold text-neon-green">{selectedIds.length} selected:</span>
            <button
              type="button"
              onClick={() => handleBulkAction('publish')}
              className="rounded bg-neon-green px-2 py-0.5 font-bold text-obsidian"
            >
              Publish Verified
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('disable')}
              className="rounded bg-amber-400 px-2 py-0.5 font-bold text-obsidian"
            >
              Disable
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('delete_drafts')}
              className="rounded bg-rose-500 px-2 py-0.5 font-bold text-white"
            >
              Delete Drafts
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search title or slug..."
          className="min-w-[180px] flex-1 rounded-xl border border-border bg-panel px-3.5 py-2 font-mono text-xs text-white placeholder-zinc-500 outline-none focus:border-neon-green"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none"
        >
          <option value="all">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="disabled">Disabled</option>
        </select>
        <select
          value={diffFilter}
          onChange={(e) => setDiffFilter(e.target.value)}
          className="rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none"
        >
          <option value="">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none"
        >
          <option value="">All Classes</option>
          {PROBLEM_CLASSES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          placeholder="Topic (e.g. graphs, dp)"
          className="w-40 rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white placeholder-zinc-500 outline-none"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border bg-panel/80 font-mono uppercase tracking-wider text-zinc-400">
            <tr>
              <th className="px-3 py-3">
                <button
                  type="button"
                  onClick={() => setSelectedIds(allSelected ? [] : problems.map((p) => p._id))}
                >
                  {allSelected ? <CheckSquare className="h-4 w-4 text-neon-green" /> : <Square className="h-4 w-4" />}
                </button>
              </th>
              <th className="px-3 py-3">Problem</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Diff / Rating</th>
              <th className="px-3 py-3">Topics</th>
              <th className="px-3 py-3 text-right">Solve %</th>
              <th className="px-3 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center font-mono text-zinc-400">
                  Loading problems...
                </td>
              </tr>
            ) : problems.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center font-mono text-zinc-500">
                  No problems match your filters.
                </td>
              </tr>
            ) : (
              problems.map((p) => {
                const testRes = selfTestResults[p._id];
                const checked = selectedIds.includes(p._id);
                return (
                  <tr key={p._id} className="hover:bg-panel/40">
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((x) => x !== p._id) : [...prev, p._id]
                          )
                        }
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 text-neon-green" />
                        ) : (
                          <Square className="h-4 w-4 text-zinc-500" />
                        )}
                      </button>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">
                        #{p.number || '—'} · {p.title}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {p.slug} • {p.testCaseCount} cases ({p.hiddenCount} hidden)
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono uppercase">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          p.status === 'published'
                            ? 'bg-neon-green/15 text-neon-green'
                            : p.status === 'disabled'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-amber-400/15 text-amber-300'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono uppercase">
                      <span
                        className={
                          p.difficulty === 'easy'
                            ? 'text-neon-green'
                            : p.difficulty === 'medium'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                        }
                      >
                        {p.difficulty}
                      </span>{' '}
                      <span style={{ color: getProblemRatingTierColor(p.rating) }}>
                        ★{p.rating}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-zinc-400">
                      {p.topics?.slice(0, 3).join(', ')}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-zinc-300">
                      {p.solveRate}%
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {testRes && (
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                              testRes.passed
                                ? 'bg-neon-green/15 text-neon-green'
                                : 'bg-red-500/15 text-red-400'
                            }`}
                          >
                            {testRes.passed
                              ? `PASS ${testRes.passedCount}/${testRes.totalCount}`
                              : `${testRes.status}`}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            clearCreateForDateKey?.();
                            setEditingProblemId(p._id);
                            setSubView('editor');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-[11px] text-white hover:border-neon-green"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelfTest(p)}
                          disabled={testingId === p._id}
                          className="rounded-lg border border-neon-purple/40 bg-neon-purple/10 px-2.5 py-1 font-mono text-[11px] font-bold text-neon-purple hover:bg-neon-purple/20 disabled:opacity-50"
                        >
                          {testingId === p._id ? 'Testing...' : 'Self-Test'}
                        </button>
                        {p.status === 'published' ? (
                          <button
                            type="button"
                            onClick={() => handleDisable(p)}
                            className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-mono text-[11px] font-bold text-amber-300"
                          >
                            Disable
                          </button>
                        ) : p.status === 'disabled' ? (
                          <button
                            type="button"
                            onClick={() => handleEnable(p)}
                            className="rounded-lg border border-neon-green/40 bg-neon-green/10 px-2.5 py-1 font-mono text-[11px] font-bold text-neon-green"
                          >
                            Enable
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteDraft(p)}
                            className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-1.5 text-rose-300"
                            title="Delete unused draft"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Audit Log Modal */}
      {showAuditLogs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold uppercase text-white">
                Problem Bank Audit Log
              </h3>
              <button
                type="button"
                onClick={() => setShowAuditLogs(false)}
                className="font-mono text-xs text-zinc-400 hover:text-white"
              >
                Close ×
              </button>
            </div>
            <div className="max-h-96 space-y-2 overflow-y-auto font-mono text-xs">
              {auditLogs.map((l) => (
                <div key={l._id} className="rounded-xl border border-white/5 bg-panel px-3 py-2">
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-neon-green">
                    {l.action}
                  </span>{' '}
                  <span className="text-white">{l.details}</span>
                  <div className="mt-0.5 text-[10px] text-zinc-500">
                    {l.performedBy?.username || 'Admin'} • {new Date(l.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Replacement Required on Disable Modal */}
      {replaceDisableModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-amber-400/50 bg-surface p-6">
            <h3 className="font-display text-base font-black uppercase text-amber-300">
              Replacement Required Before Disabling
            </h3>
            <p className="font-mono text-xs text-zinc-300">
              &quot;{replaceDisableModal.problem.title}&quot; is scheduled on upcoming daily dates:{' '}
              <strong>{replaceDisableModal.scheduledDates.join(', ')}</strong>. Choose a published replacement problem:
            </p>
            <select
              value={replacementProblemId}
              onChange={(e) => setReplacementProblemId(e.target.value)}
              className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
            >
              {problems
                .filter((p) => p.status === 'published' && p._id !== replaceDisableModal.problem._id)
                .map((p) => (
                  <option key={p._id} value={p._id}>
                    [{p.difficulty.toUpperCase()} · {p.rating}] {p.title}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplaceDisableModal(null)}
                className="rounded-xl border border-border px-4 py-2 font-mono text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!replacementProblemId}
                onClick={() => handleDisable(replaceDisableModal.problem, replacementProblemId)}
                className="rounded-xl bg-amber-400 px-4 py-2 font-mono text-xs font-bold text-obsidian"
              >
                Replace & Disable
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
