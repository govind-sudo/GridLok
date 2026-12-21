import { getISTDateKey } from '@config/istTime.js';
import { PROBLEM_CLASSES } from '@config/progression.js';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Eye,
  FlaskConical,
  History,
  Lock,
  Plus,
  Rocket,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../api/axios';
import { getProblemRatingTierColor } from '../../utils/tiers';

const PARAM_TYPES = ['int', 'long', 'double', 'string', 'bool', 'int[]', 'string[]', 'int[][]', 'char[]'];
const TOPIC_OPTIONS = [
  'arrays',
  'strings',
  'hash-maps',
  'two-pointers',
  'sliding-window',
  'stacks',
  'queues',
  'linked-list',
  'binary-search',
  'sorting',
  'greedy',
  'recursion',
  'trees',
  'graphs',
  'dp',
  'heaps',
  'bit-manipulation',
  'math',
];
const TIME_CONTROLS = ['blitz', 'rapid', 'classic'];
const DIFFICULTY_POINTS = { easy: 1, medium: 2, hard: 3 };

function toSlug(val = '') {
  return String(val)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function defaultFormState(lockedDateKey = '', defaultNextFreeDate = '') {
  return {
    _id: null,
    title: '',
    slug: '',
    difficulty: 'easy',
    rating: 1050,
    class: 'striker',
    topics: ['arrays'],
    timeControls: ['blitz', 'rapid'],
    description: '',
    inputFormat: '',
    outputFormat: '',
    constraints: ['1 <= nums.length <= 10^5'],
    examples: [
      { input: 'nums = [1, 2, 3]', output: '6', explanation: 'Sum of all telemetry elements is 6.' },
      { input: 'nums = [0]', output: '0', explanation: 'Single zero element yields 0.' },
    ],
    functionName: 'solveSignal',
    params: [{ name: 'nums', type: 'int[]' }],
    returnType: 'int',
    compareMode: 'exact',
    expectedComplexity: 'O(n)',
    referenceLanguage: 'python',
    referenceSolution:
      'class Solution:\n    def solveSignal(self, nums: List[int]) -> int:\n        return sum(nums)\n',
    bruteForceLanguage: 'python',
    bruteForceSolution: '',
    testCases: [
      { inputRaw: { nums: '[1, 2, 3]' }, expectedRaw: '6', isHidden: false, explanation: 'Example 1' },
      { inputRaw: { nums: '[0]' }, expectedRaw: '0', isHidden: false, explanation: 'Edge case zero' },
      { inputRaw: { nums: '[]' }, expectedRaw: '0', isHidden: true, explanation: 'Empty array' },
      { inputRaw: { nums: '[5, 10, 15]' }, expectedRaw: '30', isHidden: true, explanation: '' },
      { inputRaw: { nums: '[-2, 2, 9]' }, expectedRaw: '9', isHidden: true, explanation: '' },
      { inputRaw: { nums: '[100]' }, expectedRaw: '100', isHidden: true, explanation: '' },
      { inputRaw: { nums: '[1, 1, 1, 1]' }, expectedRaw: '4', isHidden: true, explanation: '' },
      { inputRaw: { nums: '[1000, 2000]' }, expectedRaw: '3000', isHidden: true, explanation: '' },
    ],
    scheduleEnabled: Boolean(lockedDateKey),
    scheduleDateKey: lockedDateKey || defaultNextFreeDate || '',
  };
}

function toRawJson(val) {
  if (val === undefined) return '';
  return JSON.stringify(val);
}

function mapDocToForm(p, lockedDateKey = '', defaultNextFreeDate = '') {
  return {
    _id: p._id,
    title: p.title || '',
    slug: p.slug || '',
    difficulty: p.difficulty || 'easy',
    rating: p.rating ?? 1200,
    class: p.class || 'striker',
    topics: p.topics || [],
    timeControls: p.timeControls || ['rapid'],
    description: p.description || '',
    inputFormat: p.inputFormat || '',
    outputFormat: p.outputFormat || '',
    constraints: p.constraints || [],
    examples: p.examples || [],
    functionName: p.functionName || 'solve',
    params: p.params || [{ name: 'nums', type: 'int[]' }],
    returnType: p.returnType || 'int',
    compareMode: p.compareMode || 'exact',
    expectedComplexity: p.expectedComplexity || '',
    referenceLanguage: p.referenceLanguage || 'python',
    referenceSolution: p.referenceSolution || '',
    bruteForceLanguage: p.bruteForceLanguage || 'python',
    bruteForceSolution: p.bruteForceSolution || '',
    testCases: (p.testCases || []).map((tc) => {
      const inputRaw = {};
      for (const param of p.params || []) {
        inputRaw[param.name] = toRawJson(tc.input?.[param.name]);
      }
      return {
        inputRaw,
        expectedRaw: toRawJson(tc.expected),
        isHidden: Boolean(tc.isHidden),
        explanation: tc.explanation || '',
      };
    }),
    scheduleEnabled: Boolean(lockedDateKey),
    scheduleDateKey: lockedDateKey || defaultNextFreeDate || '',
  };
}

export default function AdminProblemForm({
  problemId = null,
  lockedDateKey = '',
  defaultNextFreeDate = '',
  onBack,
  onSaved,
  setActionMsg,
  setError,
}) {
  const [form, setForm] = useState(() => defaultFormState(lockedDateKey, defaultNextFreeDate));
  const [autoSlug, setAutoSlug] = useState(!problemId);
  const [problemStatus, setProblemStatus] = useState('draft');
  const [dailyLock, setDailyLock] = useState({ locked: false });
  const [usage, setUsage] = useState(null);
  const [revisions, setRevisions] = useState([]);
  const [loading, setLoading] = useState(Boolean(problemId));

  const [statementPreview, setStatementPreview] = useState(false);
  const [starterCode, setStarterCode] = useState({ javascript: '', python: '', cpp: '', java: '' });
  const [starterLang, setStarterLang] = useState('javascript');
  const [warnings, setWarnings] = useState([]);
  const [validationErrors, setValidationErrors] = useState([]);

  const [selfTestResult, setSelfTestResult] = useState(null);
  const [selfTestPassed, setSelfTestPassed] = useState(false);
  const [busyAction, setBusyAction] = useState('');

  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [conflictModal, setConflictModal] = useState(null);
  const [showRevisions, setShowRevisions] = useState(false);

  const serializePayload = useCallback(() => {
    const parsedCases = form.testCases.map((tc, idx) => {
      const inputObj = {};
      for (const p of form.params) {
        const raw = tc.inputRaw?.[p.name] ?? '';
        try {
          inputObj[p.name] = JSON.parse(raw);
        } catch {
          throw new Error(`Test case #${idx + 1} param "${p.name}" has invalid JSON`);
        }
      }
      let expected;
      try {
        expected = JSON.parse(tc.expectedRaw ?? '');
      } catch {
        throw new Error(`Test case #${idx + 1} expected output has invalid JSON`);
      }
      return {
        input: inputObj,
        expected,
        isHidden: Boolean(tc.isHidden),
        explanation: tc.explanation || '',
      };
    });

    return {
      _id: form._id,
      title: form.title,
      slug: form.slug,
      difficulty: form.difficulty,
      rating: Number(form.rating),
      class: form.class,
      topics: form.topics,
      timeControls: form.timeControls,
      description: form.description,
      inputFormat: form.inputFormat,
      outputFormat: form.outputFormat,
      constraints: form.constraints,
      examples: form.examples,
      functionName: form.functionName,
      params: form.params,
      returnType: form.returnType,
      compareMode: form.compareMode,
      expectedComplexity: form.expectedComplexity,
      referenceLanguage: form.referenceLanguage,
      referenceSolution: form.referenceSolution,
      bruteForceLanguage: form.bruteForceLanguage,
      bruteForceSolution: form.bruteForceSolution,
      testCases: parsedCases,
    };
  }, [form]);

  // Load existing problem if editing
  useEffect(() => {
    if (!problemId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get(`/admin/problems/${problemId}`)
      .then((res) => {
        const p = res.data.problem;
        setForm(mapDocToForm(p, lockedDateKey, defaultNextFreeDate));
        setProblemStatus(p.status || 'published');
        setDailyLock(res.data.dailyLock || { locked: false });
        setUsage(res.data.usage || null);
        setRevisions(p.revisions || []);
        setWarnings(res.data.warnings || []);
        setStarterCode(p.starterCode || {});
        setSelfTestPassed(Boolean(p.selfTestPassed));
      })
      .catch((err) => setError(err.response?.data?.message || 'Failed to load problem'))
      .finally(() => setLoading(false));
  }, [defaultNextFreeDate, lockedDateKey, problemId, setError]);

  // Fetch starter code preview whenever signature changes
  useEffect(() => {
    if (!form.functionName || form.params.length === 0 || !form.returnType) return;
    const t = setTimeout(() => {
      api
        .post('/admin/problems/preview-starter', {
          functionName: form.functionName,
          params: form.params,
          returnType: form.returnType,
        })
        .then((res) => setStarterCode(res.data.starterCode || {}))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [form.functionName, form.params, form.returnType]);

  // Refresh quality warnings live
  const refreshQualityWarnings = useCallback(() => {
    try {
      const payload = serializePayload();
      api
        .post('/admin/problems/warnings', { ...payload, requirePublishReady: true })
        .then((res) => {
          setWarnings(res.data.warnings || []);
          setValidationErrors(res.data.validationErrors || []);
        })
        .catch(() => {});
    } catch (e) {
      setValidationErrors([e.message]);
    }
  }, [serializePayload]);

  useEffect(() => {
    const t = setTimeout(refreshQualityWarnings, 500);
    return () => clearTimeout(t);
  }, [refreshQualityWarnings]);

  const upsertSavedProblem = async () => {
    const payload = serializePayload();
    if (form._id) {
      const { data } = await api.put(`/admin/problems/${form._id}`, payload);
      setForm((prev) => ({ ...prev, slug: data.problem.slug }));
      if (data.submissionWarning) {
        setActionMsg(data.submissionWarning);
      }
      return data.problem._id;
    }
    const { data } = await api.post('/admin/problems/draft', payload);
    setForm((prev) => ({ ...prev, _id: data.problem._id, slug: data.problem.slug }));
    setProblemStatus('draft');
    return data.problem._id;
  };

  const handleSaveDraft = async () => {
    setBusyAction('draft');
    setError('');
    setActionMsg('');
    try {
      await upsertSavedProblem();
      setSelfTestPassed(false);
      setActionMsg(`Saved "${form.title || 'Problem'}" cleanly`);
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to save draft');
    } finally {
      setBusyAction('');
    }
  };

  const handleRunSelfTest = async () => {
    setBusyAction('selftest');
    setError('');
    setActionMsg('');
    try {
      const savedId = await upsertSavedProblem();
      const { data } = await api.post(`/admin/problems/${savedId}/self-test`);
      setSelfTestResult(data);
      setSelfTestPassed(Boolean(data.passed));
      if (data.passed) {
        setActionMsg(`Self-Test Passed (${data.passedCount}/${data.totalCount} cases)`);
      } else {
        setError(`Self-Test Failed (${data.status}): ${data.passedCount}/${data.totalCount} passed`);
      }
    } catch (err) {
      setSelfTestPassed(false);
      setError(err.response?.data?.message || err.message || 'Self-test failed');
    } finally {
      setBusyAction('');
    }
  };

  const handlePublish = async (withSchedule = false, conflictStrategy = null) => {
    setBusyAction('publish');
    setError('');
    setActionMsg('');
    try {
      const savedId = await upsertSavedProblem();
      const scheduleDateKey = withSchedule ? form.scheduleDateKey : undefined;
      const { data } = await api.post(`/admin/problems/${savedId}/publish`, {
        scheduleDateKey,
        conflictStrategy,
      });
      setProblemStatus('published');
      setSelfTestPassed(true);
      setConflictModal(null);
      if (data.selfTest) setSelfTestResult(data.selfTest);
      setActionMsg(
        data.scheduledDateKey
          ? `Published "${form.title}" & scheduled for ${data.scheduledDateKey} IST!`
          : `Published "${form.title}" to Problem Bank!`
      );
      onSaved?.();
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 409 && d?.conflict) {
        setConflictModal(d);
      } else {
        if (d?.selfTest) {
          setSelfTestResult(d.selfTest);
          setSelfTestPassed(false);
        }
        setError(d?.message || err.message || 'Publish failed');
      }
    } finally {
      setBusyAction('');
    }
  };

  const handleRollback = async (version) => {
    if (!form._id) return;
    setBusyAction('rollback');
    setError('');
    try {
      const { data } = await api.post(`/admin/problems/${form._id}/rollback/${version}`);
      setForm(mapDocToForm(data.problem, lockedDateKey, defaultNextFreeDate));
      setRevisions(data.problem.revisions || []);
      setActionMsg(`Rolled back to revision v${version}`);
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Rollback failed');
    } finally {
      setBusyAction('');
    }
  };

  const handlePasteCasesSubmit = () => {
    try {
      const parsed = JSON.parse(pasteJsonText);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const converted = arr.map((tc) => {
        const inputRaw = {};
        for (const p of form.params) {
          inputRaw[p.name] = toRawJson(tc?.input?.[p.name]);
        }
        return {
          inputRaw,
          expectedRaw: toRawJson(tc?.expected),
          isHidden: Boolean(tc?.isHidden),
          explanation: tc?.explanation || '',
        };
      });
      setForm((prev) => ({ ...prev, testCases: [...prev.testCases, ...converted] }));
      setPasteModalOpen(false);
      setPasteJsonText('');
    } catch (err) {
      setError(`Invalid pasted test cases JSON: ${err.message}`);
    }
  };

  const points = DIFFICULTY_POINTS[form.difficulty] || 1;
  const ratingColor = useMemo(() => getProblemRatingTierColor(form.rating), [form.rating]);
  const todayIstKey = getISTDateKey();

  if (loading) {
    return <div className="py-12 font-mono text-xs text-zinc-400">Loading problem editor...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-zinc-300 hover:border-white/30"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-black uppercase text-white">
                {form._id ? `Edit: ${form.title}` : 'Create New Problem'}
              </h2>
              <span
                className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  problemStatus === 'published'
                    ? 'bg-neon-green/15 text-neon-green'
                    : problemStatus === 'disabled'
                      ? 'bg-rose-500/15 text-rose-300'
                      : 'bg-amber-400/15 text-amber-300'
                }`}
              >
                {problemStatus}
              </span>
              {selfTestPassed && (
                <span className="inline-flex items-center gap-1 rounded bg-neon-green/15 px-2 py-0.5 font-mono text-[10px] font-bold text-neon-green">
                  <CheckCircle2 className="h-3 w-3" /> Self-Test Passed
                </span>
              )}
            </div>
            <p className="font-mono text-[11px] text-zinc-400">
              {lockedDateKey
                ? `Prefilled & locked for Daily Challenge: ${lockedDateKey} IST`
                : 'Drafts remain hidden until Self-Test passes and you click Publish.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {revisions.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRevisions((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-zinc-300 hover:border-neon-purple"
            >
              <History className="h-3.5 w-3.5" />
              Revisions ({revisions.length})
            </button>
          )}
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-panel px-3.5 py-2 font-mono text-xs font-bold text-white hover:border-white/40 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {busyAction === 'draft' ? 'Saving...' : problemStatus === 'published' ? 'Save Changes' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={handleRunSelfTest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neon-purple/50 bg-neon-purple/15 px-3.5 py-2 font-mono text-xs font-bold text-purple-200 hover:bg-neon-purple/25 disabled:opacity-50"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            {busyAction === 'selftest' ? 'Testing...' : 'Run Self-Test'}
          </button>
          <button
            type="button"
            disabled={Boolean(busyAction) || !selfTestPassed}
            onClick={() => handlePublish(false)}
            title={!selfTestPassed ? 'Run Self-Test and pass all cases before publishing' : 'Publish problem'}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neon-green px-3.5 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Rocket className="h-3.5 w-3.5" />
            Publish
          </button>
          {form.scheduleEnabled && form.scheduleDateKey && (
            <button
              type="button"
              disabled={Boolean(busyAction) || !selfTestPassed}
              onClick={() => handlePublish(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 font-mono text-xs font-bold text-obsidian hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Calendar className="h-3.5 w-3.5" />
              Publish + Schedule ({form.scheduleDateKey})
            </button>
          )}
        </div>
      </div>

      {/* Safety Locks & Submission Warnings */}
      {dailyLock.locked && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/10 px-4 py-3 font-mono text-xs text-rose-200">
          <Lock className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{dailyLock.message}</span>
        </div>
      )}

      {usage && (usage.submissionCount > 0 || usage.dailyAttemptCount > 0) && problemStatus === 'published' && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 font-mono text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Warning: This published problem has {usage.submissionCount + usage.dailyAttemptCount} player submissions. Editing statements or test cases may affect historical stats.
          </span>
        </div>
      )}

      {/* Revisions Drawer */}
      {showRevisions && revisions.length > 0 && (
        <div className="rounded-2xl border border-neon-purple/40 bg-surface p-5">
          <h3 className="font-display text-sm font-bold uppercase text-purple-200">
            Published Revision History
          </h3>
          <div className="mt-3 space-y-2 font-mono text-xs">
            {[...revisions].reverse().map((rev) => (
              <div
                key={rev.version}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel px-3.5 py-2"
              >
                <div>
                  <span className="font-bold text-neon-green">v{rev.version}</span> ·{' '}
                  <span className="text-white">{rev.note}</span> ·{' '}
                  <span className="text-zinc-400">
                    {rev.publishedBy?.username || 'Admin'} at{' '}
                    {new Date(rev.publishedAt).toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={dailyLock.locked || Boolean(busyAction)}
                  onClick={() => handleRollback(rev.version)}
                  className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-400/20 disabled:opacity-40"
                >
                  Rollback to v{rev.version}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quality Warnings & Validation */}
      {(warnings.length > 0 || validationErrors.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {validationErrors.length > 0 && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 font-mono text-xs">
              <div className="font-bold uppercase text-rose-300">
                Publish Blockers ({validationErrors.length})
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-rose-200">
                {validationErrors.slice(0, 6).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 font-mono text-xs">
              <div className="font-bold uppercase text-amber-300">
                Quality Warnings ({warnings.length})
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-amber-200">
                {warnings.map((w) => (
                  <li key={w.code}>{w.message}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Self-Test Per-Case Results */}
      {selfTestResult && (
        <div className="rounded-2xl border border-border bg-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {selfTestResult.passed ? (
                <CheckCircle2 className="h-5 w-5 text-neon-green" />
              ) : (
                <XCircle className="h-5 w-5 text-rose-400" />
              )}
              <span
                className={`font-display text-base font-black uppercase ${
                  selfTestResult.passed ? 'text-neon-green' : 'text-rose-400'
                }`}
              >
                Self-Test: {selfTestResult.passed ? 'PASSED' : selfTestResult.status}
              </span>
              <span className="font-mono text-xs text-zinc-400">
                {selfTestResult.passedCount}/{selfTestResult.totalCount} cases •{' '}
                {selfTestResult.runtimeMs || 0} ms
              </span>
            </div>

            {selfTestResult.fuzz && (
              <span
                className={`rounded px-2.5 py-1 font-mono text-xs font-bold ${
                  selfTestResult.fuzz.passed
                    ? 'bg-neon-green/15 text-neon-green'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                Brute-Force 100-Fuzz:{' '}
                {selfTestResult.fuzz.passed
                  ? '100/100 Matched'
                  : `Mismatch on fuzz #${selfTestResult.fuzz.mismatch?.index}`}
              </span>
            )}
          </div>

          {selfTestResult.compileError && (
            <pre className="mt-3 max-h-36 overflow-auto rounded-xl bg-obsidian p-3 font-mono text-xs text-rose-300">
              {selfTestResult.compileError}
            </pre>
          )}

          {selfTestResult.fuzz?.mismatch && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 font-mono text-xs text-rose-200">
              Fuzz Mismatch Input: {JSON.stringify(selfTestResult.fuzz.mismatch.input)} | Ref:{' '}
              {JSON.stringify(selfTestResult.fuzz.mismatch.refOutput)} vs Brute:{' '}
              {JSON.stringify(selfTestResult.fuzz.mismatch.bruteOutput)}
            </div>
          )}

          <div className="mt-3 max-h-60 overflow-x-auto overflow-y-auto rounded-xl border border-border">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-border bg-panel text-[11px] uppercase text-zinc-400">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Runtime</th>
                  <th className="px-3 py-2">Got</th>
                  <th className="px-3 py-2">Expected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {(selfTestResult.cases || []).map((c) => (
                  <tr key={c.index}>
                    <td className="px-3 py-2 text-zinc-400">#{c.index + 1}</td>
                    <td
                      className={`px-3 py-2 font-bold uppercase ${
                        c.passed ? 'text-neon-green' : 'text-rose-400'
                      }`}
                    >
                      {c.status}
                    </td>
                    <td className="px-3 py-2 text-zinc-400">{c.runtimeMs} ms</td>
                    <td className="px-3 py-2 text-zinc-200">{JSON.stringify(c.userOutput)}</td>
                    <td className="px-3 py-2 text-neon-green">{JSON.stringify(c.expected)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Core Metadata */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-border bg-surface p-5 lg:col-span-7">
          <h3 className="font-display text-sm font-bold uppercase text-white">
            1. Problem Metadata & Statement
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Title</label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => {
                  const t = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    title: t,
                    slug: autoSlug ? toSlug(t) : prev.slug,
                  }));
                }}
                placeholder="e.g., Beacon Hop Threshold"
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-sans text-sm text-white outline-none focus:border-neon-green"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between font-mono text-xs text-zinc-400">
                <span>Slug (unique)</span>
                <label className="inline-flex items-center gap-1 text-[10px]">
                  <input
                    type="checkbox"
                    checked={autoSlug}
                    onChange={(e) => setAutoSlug(e.target.checked)}
                  />
                  Auto
                </label>
              </div>
              <input
                type="text"
                value={form.slug}
                onChange={(e) => {
                  setAutoSlug(false);
                  setForm((prev) => ({ ...prev, slug: toSlug(e.target.value) }));
                }}
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-zinc-200 outline-none focus:border-neon-green"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm((prev) => ({ ...prev, difficulty: e.target.value }))}
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              >
                <option value="easy">Easy (1 pt)</option>
                <option value="medium">Medium (2 pts)</option>
                <option value="hard">Hard (3 pts)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">
                Rating ({points}pt)
              </label>
              <input
                type="number"
                min={800}
                max={2800}
                value={form.rating}
                onChange={(e) => setForm((prev) => ({ ...prev, rating: Number(e.target.value) }))}
                style={{ color: ratingColor }}
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs font-bold outline-none focus:border-neon-green"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Class</label>
              <select
                value={form.class}
                onChange={(e) => setForm((prev) => ({ ...prev, class: e.target.value }))}
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              >
                {PROBLEM_CLASSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Expected Complexity</label>
              <input
                type="text"
                value={form.expectedComplexity}
                onChange={(e) => setForm((prev) => ({ ...prev, expectedComplexity: e.target.value }))}
                placeholder="O(n log n)"
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-mono text-xs text-zinc-400">
              Topics & Time Controls
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TOPIC_OPTIONS.map((t) => {
                const active = form.topics.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        topics: active
                          ? prev.topics.filter((x) => x !== t)
                          : [...prev.topics, t],
                      }))
                    }
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] transition ${
                      active
                        ? 'border-neon-green bg-neon-green/15 text-neon-green'
                        : 'border-border bg-panel text-zinc-400 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {TIME_CONTROLS.map((tc) => {
                const active = form.timeControls.includes(tc);
                return (
                  <button
                    key={tc}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        timeControls: active
                          ? prev.timeControls.filter((x) => x !== tc)
                          : [...prev.timeControls, tc],
                      }))
                    }
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] uppercase ${
                      active
                        ? 'border-neon-purple bg-neon-purple/20 text-purple-200'
                        : 'border-border bg-panel text-zinc-500'
                    }`}
                  >
                    {tc}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="font-mono text-xs text-zinc-400">Statement (Markdown)</label>
              <button
                type="button"
                onClick={() => setStatementPreview((p) => !p)}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-neon-green hover:underline"
              >
                <Eye className="h-3 w-3" />
                {statementPreview ? 'Edit Markdown' : 'Live Preview'}
              </button>
            </div>
            {statementPreview ? (
              <div className="min-h-[120px] whitespace-pre-wrap rounded-xl border border-border bg-panel p-3 text-sm text-zinc-200">
                {form.description || '(Empty statement)'}
              </div>
            ) : (
              <textarea
                rows={5}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Write an original GridLok-themed problem statement (>= 80 chars)..."
                className="w-full rounded-xl border border-border bg-panel p-3 font-sans text-sm text-white outline-none focus:border-neon-green"
              />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Input Format</label>
              <input
                type="text"
                value={form.inputFormat}
                onChange={(e) => setForm((prev) => ({ ...prev, inputFormat: e.target.value }))}
                placeholder="Array of telemetry ints"
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-zinc-400">Output Format</label>
              <input
                type="text"
                value={form.outputFormat}
                onChange={(e) => setForm((prev) => ({ ...prev, outputFormat: e.target.value }))}
                placeholder="Single integer sum"
                className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white"
              />
            </div>
          </div>

          {/* Constraints & Examples */}
          <div className="space-y-3 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase text-zinc-300">Constraints</span>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, constraints: [...p.constraints, ''] }))}
                className="text-xs font-mono text-neon-green hover:underline"
              >
                + Add Constraint
              </button>
            </div>
            {form.constraints.map((c, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  type="text"
                  value={c}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      constraints: p.constraints.map((x, i) => (i === idx ? e.target.value : x)),
                    }))
                  }
                  className="flex-1 rounded-lg border border-border bg-panel px-3 py-1.5 font-mono text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      constraints: p.constraints.filter((_, i) => i !== idx),
                    }))
                  }
                  className="text-rose-400 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}

            <div className="flex items-center justify-between pt-2">
              <span className="font-mono text-xs font-bold uppercase text-zinc-300">
                Examples (min 2 with explanations)
              </span>
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({
                    ...p,
                    examples: [...p.examples, { input: '', output: '', explanation: '' }],
                  }))
                }
                className="text-xs font-mono text-neon-green hover:underline"
              >
                + Add Example
              </button>
            </div>
            {form.examples.map((ex, idx) => (
              <div key={idx} className="space-y-2 rounded-xl border border-border bg-panel p-3">
                <div className="flex justify-between font-mono text-[11px] text-zinc-400">
                  <span>Example {idx + 1}</span>
                  {form.examples.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          examples: p.examples.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-rose-400"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={ex.input}
                    placeholder="Input display"
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        examples: p.examples.map((x, i) => (i === idx ? { ...x, input: e.target.value } : x)),
                      }))
                    }
                    className="rounded-lg border border-border bg-obsidian px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                  <input
                    type="text"
                    value={ex.output}
                    placeholder="Output display"
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        examples: p.examples.map((x, i) => (i === idx ? { ...x, output: e.target.value } : x)),
                      }))
                    }
                    className="rounded-lg border border-border bg-obsidian px-2.5 py-1.5 font-mono text-xs text-white"
                  />
                </div>
                <input
                  type="text"
                  value={ex.explanation}
                  placeholder="Explanation"
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      examples: p.examples.map((x, i) =>
                        i === idx ? { ...x, explanation: e.target.value } : x
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-border bg-obsidian px-2.5 py-1.5 font-mono text-xs text-zinc-200"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Signature, Starter Code Preview & Daily Schedule */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <h3 className="font-display text-sm font-bold uppercase text-white">
              2. Function Signature & Starter Code
            </h3>

            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-mono text-[11px] text-zinc-400">Function</label>
                <input
                  type="text"
                  disabled={dailyLock.locked}
                  value={form.functionName}
                  onChange={(e) => setForm((p) => ({ ...p, functionName: e.target.value }))}
                  className="w-full rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-50"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-zinc-400">Return Type</label>
                <select
                  disabled={dailyLock.locked}
                  value={form.returnType}
                  onChange={(e) => setForm((p) => ({ ...p, returnType: e.target.value }))}
                  className="w-full rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-50"
                >
                  {PARAM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] text-zinc-400">Compare</label>
                <select
                  disabled={dailyLock.locked}
                  value={form.compareMode}
                  onChange={(e) => setForm((p) => ({ ...p, compareMode: e.target.value }))}
                  className="w-full rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-50"
                >
                  <option value="exact">exact</option>
                  <option value="unordered">unordered</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                <span>Parameters</span>
                <button
                  type="button"
                  disabled={dailyLock.locked}
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      params: [...p.params, { name: `arg${p.params.length + 1}`, type: 'int' }],
                    }))
                  }
                  className="text-neon-green hover:underline disabled:opacity-40"
                >
                  + Add Param
                </button>
              </div>
              {form.params.map((p, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    disabled={dailyLock.locked}
                    value={p.name}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        params: prev.params.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                      }))
                    }
                    className="flex-1 rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-50"
                  />
                  <select
                    disabled={dailyLock.locked}
                    value={p.type}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        params: prev.params.map((x, i) => (i === idx ? { ...x, type: e.target.value } : x)),
                      }))
                    }
                    className="rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-white disabled:opacity-50"
                  >
                    {PARAM_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  {form.params.length > 1 && (
                    <button
                      type="button"
                      disabled={dailyLock.locked}
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          params: prev.params.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-rose-400 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Starter Code Preview Tabs */}
            <div className="pt-2">
              <div className="mb-1.5 flex gap-1.5">
                {['javascript', 'python', 'cpp', 'java'].map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setStarterLang(lang)}
                    className={`rounded px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                      starterLang === lang ? 'bg-neon-purple text-white' : 'bg-panel text-zinc-400'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
              <pre className="max-h-32 overflow-auto rounded-xl border border-border bg-obsidian p-3 font-mono text-[11px] text-neon-green">
                {starterCode?.[starterLang] || '// Generating starter code...'}
              </pre>
            </div>
          </div>

          {/* Optional Section: Schedule as Daily Challenge */}
          <div className="space-y-3 rounded-2xl border border-amber-400/40 bg-surface p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase text-amber-300">
                <Calendar className="h-4 w-4" />
                3. Schedule as Daily Challenge
              </h3>
              <label className="inline-flex items-center gap-2 font-mono text-xs text-zinc-200">
                <input
                  type="checkbox"
                  disabled={Boolean(lockedDateKey)}
                  checked={form.scheduleEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, scheduleEnabled: e.target.checked }))}
                />
                Enable
              </label>
            </div>
            {form.scheduleEnabled ? (
              <div>
                <label className="mb-1 block font-mono text-xs text-zinc-400">
                  Target IST Date ({lockedDateKey ? 'Locked from Calendar' : 'Defaults to next free date'})
                </label>
                <input
                  type="date"
                  min={todayIstKey}
                  disabled={Boolean(lockedDateKey)}
                  value={form.scheduleDateKey}
                  onChange={(e) => setForm((p) => ({ ...p, scheduleDateKey: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-amber-400 disabled:opacity-70"
                />
              </div>
            ) : (
              <p className="font-mono text-xs text-zinc-500">
                Optional: enable to atomically publish and assign this problem to an IST Daily Challenge date.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Test Cases Editor */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold uppercase text-white">
              4. Test Cases ({form.testCases.length} total •{' '}
              {form.testCases.filter((t) => t.isHidden).length} hidden)
            </h3>
            <p className="font-mono text-[11px] text-zinc-400">
              Provide valid JSON matching each parameter type and return type ({form.returnType}).
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={dailyLock.locked}
              onClick={() => setPasteModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-panel px-3 py-1.5 font-mono text-xs text-zinc-200 hover:border-neon-purple disabled:opacity-40"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Paste JSON
            </button>
            <button
              type="button"
              disabled={dailyLock.locked}
              onClick={() => {
                const inputRaw = {};
                form.params.forEach((p) => {
                  inputRaw[p.name] = p.type.includes('[]') ? '[]' : '0';
                });
                setForm((prev) => ({
                  ...prev,
                  testCases: [
                    ...prev.testCases,
                    { inputRaw, expectedRaw: '0', isHidden: true, explanation: '' },
                  ],
                }));
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-neon-green/15 px-3 py-1.5 font-mono text-xs font-bold text-neon-green hover:bg-neon-green/25 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Case
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left font-mono text-xs">
            <thead className="border-b border-border bg-panel text-[11px] uppercase text-zinc-400">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Inputs (JSON per param)</th>
                <th className="px-3 py-2">Expected ({form.returnType})</th>
                <th className="px-3 py-2">Hidden</th>
                <th className="px-3 py-2">Explanation</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {form.testCases.map((tc, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2 text-zinc-400">#{idx + 1}</td>
                  <td className="space-y-1 px-3 py-2">
                    {form.params.map((p) => (
                      <div key={p.name} className="flex items-center gap-1.5">
                        <span className="w-20 truncate text-[11px] text-zinc-400">{p.name}:</span>
                        <input
                          type="text"
                          disabled={dailyLock.locked}
                          value={tc.inputRaw?.[p.name] ?? ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            setForm((prev) => ({
                              ...prev,
                              testCases: prev.testCases.map((c, i) =>
                                i === idx
                                  ? { ...c, inputRaw: { ...c.inputRaw, [p.name]: v } }
                                  : c
                              ),
                            }));
                          }}
                          className="min-w-[140px] flex-1 rounded border border-border bg-panel px-2 py-1 text-xs text-white disabled:opacity-50"
                        />
                      </div>
                    ))}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      disabled={dailyLock.locked}
                      value={tc.expectedRaw ?? ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          testCases: prev.testCases.map((c, i) =>
                            i === idx ? { ...c, expectedRaw: v } : c
                          ),
                        }));
                      }}
                      className="w-32 rounded border border-border bg-panel px-2 py-1 text-xs text-neon-green disabled:opacity-50"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      disabled={dailyLock.locked}
                      checked={Boolean(tc.isHidden)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setForm((prev) => ({
                          ...prev,
                          testCases: prev.testCases.map((c, i) =>
                            i === idx ? { ...c, isHidden: checked } : c
                          ),
                        }));
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      disabled={dailyLock.locked}
                      value={tc.explanation || ''}
                      placeholder="Optional"
                      onChange={(e) => {
                        const v = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          testCases: prev.testCases.map((c, i) =>
                            i === idx ? { ...c, explanation: v } : c
                          ),
                        }));
                      }}
                      className="w-36 rounded border border-border bg-panel px-2 py-1 text-xs text-zinc-300 disabled:opacity-50"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={dailyLock.locked || idx === 0}
                        onClick={() =>
                          setForm((prev) => {
                            const arr = [...prev.testCases];
                            [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                            return { ...prev, testCases: arr };
                          })
                        }
                        className="rounded border border-border p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={dailyLock.locked || idx === form.testCases.length - 1}
                        onClick={() =>
                          setForm((prev) => {
                            const arr = [...prev.testCases];
                            [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                            return { ...prev, testCases: arr };
                          })
                        }
                        className="rounded border border-border p-1 text-zinc-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={dailyLock.locked}
                        title="Duplicate case"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            testCases: [
                              ...prev.testCases.slice(0, idx + 1),
                              { ...tc, inputRaw: { ...tc.inputRaw } },
                              ...prev.testCases.slice(idx + 1),
                            ],
                          }))
                        }
                        className="rounded border border-border p-1 text-zinc-400 hover:text-neon-green disabled:opacity-30"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={dailyLock.locked || form.testCases.length <= 1}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            testCases: prev.testCases.filter((_, i) => i !== idx),
                          }))
                        }
                        className="rounded border border-border p-1 text-rose-400 hover:bg-rose-500/10 disabled:opacity-30"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Reference & Brute Force Solutions */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-2 rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase text-white">
              5. Reference Solution (Required)
            </h3>
            <select
              value={form.referenceLanguage}
              onChange={(e) => setForm((p) => ({ ...p, referenceLanguage: e.target.value }))}
              className="rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-xs text-white"
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
            </select>
          </div>
          <textarea
            rows={10}
            value={form.referenceSolution}
            onChange={(e) => {
              setSelfTestPassed(false);
              setForm((p) => ({ ...p, referenceSolution: e.target.value }));
            }}
            className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-neon-green outline-none focus:border-neon-green"
          />
        </div>

        <div className="space-y-2 rounded-2xl border border-border bg-surface p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase text-zinc-300">
              6. Brute-Force Solution (Optional — 100 Fuzz Checks)
            </h3>
            <select
              value={form.bruteForceLanguage}
              onChange={(e) => setForm((p) => ({ ...p, bruteForceLanguage: e.target.value }))}
              className="rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-xs text-white"
            >
              <option value="python">Python</option>
              <option value="javascript">JavaScript</option>
            </select>
          </div>
          <textarea
            rows={10}
            value={form.bruteForceSolution}
            onChange={(e) => {
              setSelfTestPassed(false);
              setForm((p) => ({ ...p, bruteForceSolution: e.target.value }));
            }}
            placeholder="Optional slower brute-force solution to cross-check 100 random inputs during Self-Test..."
            className="w-full rounded-xl border border-border bg-obsidian p-3 font-mono text-xs text-zinc-200 outline-none focus:border-neon-purple"
          />
        </div>
      </div>

      {/* Paste JSON Cases Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-3 rounded-2xl border border-border bg-surface p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold uppercase text-white">
              Paste Test Cases JSON Array
            </h3>
            <textarea
              rows={7}
              value={pasteJsonText}
              onChange={(e) => setPasteJsonText(e.target.value)}
              placeholder='[{"input": {"nums": [1, 2]}, "expected": 3, "isHidden": true}]'
              className="w-full rounded-xl border border-border bg-panel p-3 font-mono text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="rounded-xl border border-border px-4 py-2 font-mono text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePasteCasesSubmit}
                className="rounded-xl bg-neon-green px-4 py-2 font-mono text-xs font-bold text-obsidian"
              >
                Append Cases
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Daily Schedule Conflict Modal */}
      {conflictModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-amber-400/50 bg-surface p-6 shadow-2xl">
            <h3 className="font-display text-lg font-black uppercase text-amber-300">
              Schedule Date Conflict ({conflictModal.dateKey})
            </h3>
            <p className="font-mono text-xs text-zinc-300">
              {conflictModal.message} Nothing was published or scheduled yet. Choose how to proceed:
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflictModal(null)}
                className="rounded-xl border border-border px-3.5 py-2 font-mono text-xs text-zinc-300"
              >
                Cancel
              </button>
              {conflictModal.nextFreeDateKey && (
                <button
                  type="button"
                  onClick={() => handlePublish(true, 'next_free')}
                  className="rounded-xl bg-neon-green px-3.5 py-2 font-mono text-xs font-bold text-obsidian"
                >
                  Use Next Free ({conflictModal.nextFreeDateKey})
                </button>
              )}
              {!conflictModal.isLiveConflict && (
                <button
                  type="button"
                  onClick={() => handlePublish(true, 'swap')}
                  className="rounded-xl bg-amber-400 px-3.5 py-2 font-mono text-xs font-bold text-obsidian"
                >
                  Swap Existing Out
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
