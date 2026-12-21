import { BADGE_CATALOG } from '@config/progression.js';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flag, Shuffle } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import api from '../api/axios';
import ReportModal from '../components/ReportModal';
import { ClassBadge, DifficultyIntensity } from '../components/ui/ClassIcon';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { playSound } from '../utils/sound';
import { getRankInfo } from '../utils/tiers';

const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript', monaco: 'javascript' },
  { id: 'python', label: 'Python', monaco: 'python' },
  { id: 'cpp', label: 'C++', monaco: 'cpp' },
  { id: 'java', label: 'Java', monaco: 'java' },
];

const FONT_SIZES = [12, 14, 16, 18];

const STATUS_LABELS = {
  accepted: 'Accepted',
  passed: 'Passed',
  wrong_answer: 'Wrong Answer',
  'wrong answer': 'Wrong Answer',
  runtime_error: 'Runtime Error',
  'runtime error': 'Runtime Error',
  time_limit: 'Time Limit Exceeded',
  'time limit': 'Time Limit Exceeded',
  compile_error: 'Compile Error',
  'compile error': 'Compile Error',
  ran: 'Custom Run',
};

function codeStorageKey(problemId, language) {
  return `gridlok_code_${problemId}_${language}`;
}

function formatParamValue(val, type) {
  if (type === 'string') return typeof val === 'string' ? val : String(val ?? '');
  return JSON.stringify(val);
}

function parseParamValue(raw, type) {
  if (type === 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Value cannot be empty');
  const parsed = JSON.parse(trimmed);
  if ((type === 'int' || type === 'long' || type === 'double') && typeof parsed !== 'number') {
    throw new Error(`Expected ${type}`);
  }
  if (type === 'bool' && typeof parsed !== 'boolean') {
    throw new Error('Expected boolean (true/false)');
  }
  if (type.endsWith('[]') && !Array.isArray(parsed)) {
    throw new Error(`Expected ${type} JSON array`);
  }
  return parsed;
}

function formatDisplayValue(val) {
  if (val === undefined) return '—';
  return JSON.stringify(val);
}

function renderFormattedDescription(text) {
  if (!text) return null;
  return text.split('\n\n').map((block, idx) => (
    <p key={idx} className="text-sm leading-relaxed text-zinc-300">
      {block.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, pIdx) => {
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={pIdx}
              className="rounded bg-panel px-1.5 py-0.5 font-mono text-xs text-neon-green"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={pIdx} className="font-semibold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      })}
    </p>
  ));
}

export default function Practice() {
  const { slug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const listQuery =
    location.search || sessionStorage.getItem('gridlok_practice_list_query') || '';

  const [problem, setProblem] = useState(null);
  const [userStatus, setUserStatus] = useState({ status: 'unsolved', bestRuntimeMs: null });
  const [neighbors, setNeighbors] = useState({ prevSlug: null, nextSlug: null, position: null, total: 0 });
  const [loadingProblem, setLoadingProblem] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [leftTab, setLeftTab] = useState('description');
  const [submissions, setSubmissions] = useState([]);
  const [loadingSubs, setLoadingSubs] = useState(false);

  const [language, setLanguage] = useState(
    () => user?.preferences?.defaultLanguage || 'javascript'
  );
  const [code, setCode] = useState('');
  const [fontSize, setFontSize] = useState(
    () => user?.preferences?.fontSize || 14
  );

  const [consoleTab, setConsoleTab] = useState('testcase');
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [editableCases, setEditableCases] = useState([]);
  const [activeInputCaseIdx, setActiveInputCaseIdx] = useState(0);
  const [caseInputError, setCaseInputError] = useState('');

  const [executingMode, setExecutingMode] = useState(null);
  const [execError, setExecError] = useState('');
  const [execResult, setExecResult] = useState(null);
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);

  const [leftWidthPct, setLeftWidthPct] = useState(44);
  const [consoleHeightPx, setConsoleHeightPx] = useState(250);
  const splitContainerRef = useRef(null);
  const rightPaneRef = useRef(null);

  const runRef = useRef(null);
  const submitRef = useRef(null);

  const loadCodeForProblem = useCallback((prob, lang) => {
    if (!prob) return;
    const saved = localStorage.getItem(codeStorageKey(prob._id, lang));
    setCode(saved !== null ? saved : prob.starterCode?.[lang] || '');
  }, []);

  const fetchSubmissions = useCallback(async (problemId) => {
    if (!problemId) return;
    setLoadingSubs(true);
    try {
      const { data } = await api.get(`/problems/${problemId}/submissions`);
      setSubmissions(data.submissions || []);
    } catch {
      setSubmissions([]);
    } finally {
      setLoadingSubs(false);
    }
  }, []);

  const fetchProblemBySlug = useCallback(
    async (targetSlug, queryStr) => {
      setLoadingProblem(true);
      setLoadError('');
      setExecResult(null);
      setExecError('');
      setCaseInputError('');
      setConsoleTab('testcase');
      setLeftTab('description');

      try {
        const endpoint = targetSlug
          ? `/problems/${encodeURIComponent(targetSlug)}${queryStr || ''}`
          : '/problems/practice';
        const { data } = await api.get(endpoint);
        const loaded = data.problem;
        setProblem(loaded);
        setUserStatus(data.userStatus || { status: 'unsolved', bestRuntimeMs: null });
        setNeighbors(data.neighbors || { prevSlug: null, nextSlug: null, position: null, total: 0 });

        const initialCases = (loaded.visibleTestCases || []).map((tc) => {
          const rawParams = {};
          for (const p of loaded.params || []) {
            rawParams[p.name] = formatParamValue(tc.input?.[p.name], p.type);
          }
          return { rawParams, isCustom: false };
        });
        setEditableCases(initialCases);
        setActiveInputCaseIdx(0);
        loadCodeForProblem(loaded, language);
        fetchSubmissions(loaded._id);
      } catch (err) {
        setLoadError(
          err.response?.data?.message || 'Failed to load practice problem.'
        );
      } finally {
        setLoadingProblem(false);
      }
    },
    [fetchSubmissions, language, loadCodeForProblem]
  );

  useEffect(() => {
    fetchProblemBySlug(slug, listQuery);
    // Re-fetch only when slug or URL filter query changes
  }, [slug, location.search]);

  const handleOpenRandomFiltered = async () => {
    setLoadingProblem(true);
    try {
      const qs = new URLSearchParams(listQuery);
      if (slug) qs.set('exclude', slug);
      const { data } = await api.get(`/problems/random?${qs.toString()}`);
      if (data.slug) {
        navigate(`/practice/${data.slug}${listQuery}`);
      }
    } catch (err) {
      setLoadError(err.response?.data?.message || 'No matching random problem found.');
      setLoadingProblem(false);
    }
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    if (problem) {
      loadCodeForProblem(problem, nextLang);
    }
  };

  const handleCodeChange = (val) => {
    const nextCode = val ?? '';
    setCode(nextCode);
    if (problem) {
      localStorage.setItem(codeStorageKey(problem._id, language), nextCode);
    }
  };

  const handleResetCode = () => {
    if (!problem) return;
    const starter = problem.starterCode?.[language] || '';
    setCode(starter);
    localStorage.setItem(codeStorageKey(problem._id, language), starter);
  };

  const handleParamInputChange = (paramName, value) => {
    setCaseInputError('');
    setEditableCases((prev) =>
      prev.map((c, idx) =>
        idx === activeInputCaseIdx
          ? { ...c, rawParams: { ...c.rawParams, [paramName]: value } }
          : c
      )
    );
  };

  const handleAddCustomCase = () => {
    if (!problem || editableCases.length >= 10) return;
    const template = editableCases[editableCases.length - 1];
    const rawParams = {};
    for (const p of problem.params || []) {
      rawParams[p.name] = template?.rawParams?.[p.name] ?? '';
    }
    setEditableCases((prev) => [...prev, { rawParams, isCustom: true }]);
    setActiveInputCaseIdx(editableCases.length);
  };

  const handleRemoveCustomCase = (idxToRemove) => {
    if (editableCases.length <= 1) return;
    setEditableCases((prev) => prev.filter((_, i) => i !== idxToRemove));
    setActiveInputCaseIdx((prevIdx) =>
      prevIdx >= idxToRemove ? Math.max(0, prevIdx - 1) : prevIdx
    );
  };

  const buildCustomCasesPayload = () => {
    if (!problem) return [];
    return editableCases.map((tc, idx) => {
      const parsed = {};
      for (const p of problem.params || []) {
        try {
          parsed[p.name] = parseParamValue(tc.rawParams[p.name] ?? '', p.type);
        } catch (err) {
          throw new Error(`Case ${idx + 1} (${p.name}): ${err.message}`);
        }
      }
      return { input: parsed };
    });
  };

  const handleRun = useCallback(async () => {
    if (!problem || executingMode) return;
    setCaseInputError('');
    setExecError('');

    let customTestCases;
    try {
      customTestCases = buildCustomCasesPayload();
    } catch (err) {
      setConsoleOpen(true);
      setConsoleTab('testcase');
      setCaseInputError(err.message);
      return;
    }

    setConsoleOpen(true);
    setConsoleTab('result');
    setExecutingMode('run');

    try {
      const { data } = await api.post(`/problems/${problem._id}/run`, {
        language,
        code,
        customTestCases,
      });
      setExecResult(data);
      const firstFail = data.cases?.findIndex((c) => c.hasExpected !== false && !c.passed);
      setActiveResultIdx(firstFail >= 0 ? firstFail : 0);
    } catch (err) {
      setExecError(err.response?.data?.message || 'Failed to run code.');
    } finally {
      setExecutingMode(null);
    }
  }, [code, editableCases, executingMode, language, problem]);

  const handleSubmit = useCallback(async () => {
    if (!problem || executingMode) return;
    setExecError('');
    setConsoleOpen(true);
    setConsoleTab('result');
    setExecutingMode('submit');

    try {
      const { data } = await api.post(`/problems/${problem._id}/submit`, {
        language,
        code,
      });
      setExecResult(data);
      const firstFail = data.cases?.findIndex((c) => !c.passed);
      setActiveResultIdx(firstFail >= 0 ? firstFail : 0);
      if (data.submission) {
        setSubmissions((prev) => [data.submission, ...prev].slice(0, 10));
      }
      if (data.passed) {
        playSound('solve');
        refreshUser();
        setUserStatus((prev) => ({
          status: 'solved',
          bestRuntimeMs:
            prev.bestRuntimeMs === null || prev.bestRuntimeMs === undefined
              ? data.runtimeMs
              : Math.min(prev.bestRuntimeMs, data.runtimeMs ?? prev.bestRuntimeMs),
        }));
        if (data.xpEarned > 0) {
          pushToast({
            type: 'success',
            title: `Solved (+${data.xpEarned} XP)`,
            message: `${problem.title} accepted!`,
          });
        }
        if (data.newBadges?.length) {
          data.newBadges.forEach((bId) => {
            const meta = BADGE_CATALOG.find((b) => b.id === bId);
            pushToast({
              type: 'badge',
              title: 'Badge Unlocked!',
              message: meta ? `${meta.name} — ${meta.desc}` : bId,
            });
          });
        }
      } else {
        setUserStatus((prev) =>
          prev.status === 'solved' ? prev : { ...prev, status: 'attempted' }
        );
      }
    } catch (err) {
      setExecError(err.response?.data?.message || 'Failed to submit code.');
    } finally {
      setExecutingMode(null);
    }
  }, [code, executingMode, language, problem, pushToast, refreshUser]);

  useEffect(() => {
    runRef.current = handleRun;
    submitRef.current = handleSubmit;
  }, [handleRun, handleSubmit]);

  const handleEditorMount = (editorInstance, monaco) => {
    editorInstance.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
      () => runRef.current?.()
    );
    editorInstance.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => submitRef.current?.()
    );
  };

  const startHorizontalDrag = (e) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    const onMove = (moveEvent) => {
      const rect = container.getBoundingClientRect();
      const pct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setLeftWidthPct(Math.min(70, Math.max(25, pct)));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startVerticalDrag = (e) => {
    e.preventDefault();
    const pane = rightPaneRef.current;
    if (!pane) return;

    const onMove = (moveEvent) => {
      const rect = pane.getBoundingClientRect();
      const height = rect.bottom - moveEvent.clientY;
      setConsoleHeightPx(Math.min(rect.height - 180, Math.max(140, height)));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const currentLangMeta =
    LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
  const selectedResultCase = execResult?.cases?.[activeResultIdx] || null;
  const activeEditableCase = editableCases[activeInputCaseIdx] || null;

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-4 sm:px-6 lg:h-[calc(100vh-4rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/practice${listQuery}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-3 py-1.5 font-mono text-xs font-semibold text-zinc-200 transition hover:border-neon-green/50 hover:text-neon-green"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to List
          </Link>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-panel p-0.5">
            <button
              type="button"
              disabled={!neighbors.prevSlug || loadingProblem}
              onClick={() => navigate(`/practice/${neighbors.prevSlug}${listQuery}`)}
              title="Previous problem in list"
              className="inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-xs font-semibold text-zinc-300 transition hover:bg-surface hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            {neighbors.position && neighbors.total > 0 && (
              <span className="px-2 font-mono text-[11px] text-zinc-500">
                {neighbors.position}/{neighbors.total}
              </span>
            )}
            <button
              type="button"
              disabled={!neighbors.nextSlug || loadingProblem}
              onClick={() => navigate(`/practice/${neighbors.nextSlug}${listQuery}`)}
              title="Next problem in list"
              className="inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-xs font-semibold text-zinc-300 transition hover:bg-surface hover:text-white disabled:cursor-not-allowed disabled:opacity-35"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {problem && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              title="Report issue with this problem"
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
            >
              <Flag className="h-3.5 w-3.5" />
              Report
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenRandomFiltered}
            disabled={loadingProblem}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neon-purple/40 bg-neon-purple/10 px-3.5 py-1.5 text-xs font-semibold text-neon-purple transition hover:bg-neon-purple/20 disabled:opacity-50"
          >
            <Shuffle className="h-3.5 w-3.5" />
            {loadingProblem ? 'Loading...' : 'Random Problem'}
          </button>
        </div>
      </div>

      {problem && (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          type="problem"
          targetProblemId={problem._id}
          targetLabel={problem.title}
        />
      )}

      {loadError ? (
        <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-sm text-red-300">
          {loadError}
        </div>
      ) : loadingProblem || !problem ? (
        <div className="grid flex-1 gap-4 lg:grid-cols-2">
          <div className="min-h-[420px] animate-pulse rounded-2xl border border-border bg-surface" />
          <div className="min-h-[420px] animate-pulse rounded-2xl border border-border bg-surface" />
        </div>
      ) : (
        <div
          ref={splitContainerRef}
          className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-0"
        >
          <section
            style={{ '--left-w': `${leftWidthPct}%` }}
            className="flex min-h-[400px] flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:w-[var(--left-w)] lg:shrink-0"
          >
            <div className="flex items-center gap-1 border-b border-border bg-panel/60 px-3 py-2">
              {['description', 'submissions'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLeftTab(tab)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold capitalize transition ${
                    leftTab === tab
                      ? 'bg-surface text-neon-green border border-neon-green/30'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab === 'submissions'
                    ? `Submissions (${submissions.length})`
                    : 'Description'}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {leftTab === 'description' ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClassBadge classId={problem.class} topics={problem.topics || []} />
                      <DifficultyIntensity difficulty={problem.difficulty} points={problem.points} />
                      <span
                        className="rounded-md border px-2 py-0.5 font-mono text-xs font-bold"
                        style={{
                          color: getRankInfo(problem.rating || 1200).theme.accentText,
                          borderColor: getRankInfo(problem.rating || 1200).theme.border,
                          backgroundColor: getRankInfo(problem.rating || 1200).theme.tint,
                        }}
                      >
                        {problem.rating || 1200}
                      </span>
                      <span className="rounded-md border border-border bg-panel px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                        Acc {Number(problem.acceptance || 0).toFixed(1)}%
                      </span>
                      {problem.compareMode === 'unordered' && (
                        <span className="rounded-md border border-border bg-panel px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                          any order
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-zinc-500">
                      {problem.totalTestCases} cases
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <h1 className="text-2xl font-bold tracking-tight text-white">
                      <span className="mr-2 font-mono text-lg text-zinc-500">
                        #{problem.number || 1}
                      </span>
                      {problem.title}
                    </h1>

                    {userStatus?.status === 'solved' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-neon-green/45 bg-neon-green/10 px-3 py-1 font-mono text-xs font-bold text-neon-green">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Solved
                        {userStatus.bestRuntimeMs !== null && userStatus.bestRuntimeMs !== undefined
                          ? ` · Best ${userStatus.bestRuntimeMs} ms`
                          : ''}
                      </span>
                    ) : userStatus?.status === 'attempted' ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-400/10 px-3 py-1 font-mono text-xs font-bold text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        Attempted
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {problem.topics?.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full border border-border bg-panel px-2.5 py-0.5 font-mono text-[11px] text-zinc-400"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>

                  <div className="mt-5 space-y-3">
                    {renderFormattedDescription(problem.description)}
                  </div>

                  <div className="mt-6 space-y-3">
                    <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Examples
                    </h2>
                    {problem.examples?.map((ex, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-border bg-panel p-4 font-mono text-xs"
                      >
                        <div className="text-zinc-500">Example {idx + 1}</div>
                        <div className="mt-2 text-zinc-200">
                          <span className="text-zinc-500">Input: </span>
                          <span className="break-all text-zinc-200">{ex.input}</span>
                        </div>
                        <div className="mt-1.5 text-zinc-200">
                          <span className="text-zinc-500">Output: </span>
                          <span className="text-neon-green">{ex.output}</span>
                        </div>
                        {ex.explanation && (
                          <div className="mt-2 font-sans text-xs text-zinc-400">
                            {ex.explanation}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {problem.constraints?.length > 0 && (
                    <div className="mt-6">
                      <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Constraints
                      </h2>
                      <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-zinc-300">
                        {problem.constraints.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {loadingSubs ? (
                    <div className="py-6 font-mono text-xs text-zinc-400">
                      Loading submissions...
                    </div>
                  ) : submissions.length === 0 ? (
                    <div className="py-6 font-mono text-xs text-zinc-500">
                      No submissions yet for this problem. Hit Submit to record one.
                    </div>
                  ) : (
                    submissions.map((sub) => (
                      <button
                        key={sub._id}
                        type="button"
                        onClick={() => {
                          setLanguage(sub.language);
                          setCode(sub.code);
                          localStorage.setItem(
                            codeStorageKey(problem._id, sub.language),
                            sub.code
                          );
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-border bg-panel px-4 py-3 text-left transition hover:border-neon-purple/50"
                      >
                        <div>
                          <div
                            className={`font-mono text-xs font-bold ${
                              sub.status === 'accepted'
                                ? 'text-neon-green'
                                : 'text-red-400'
                            }`}
                          >
                            {STATUS_LABELS[sub.status] || sub.status}
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-zinc-400">
                            {sub.passedCount}/{sub.totalCount} cases •{' '}
                            {sub.language} • {sub.runtimeMs} ms
                          </div>
                        </div>
                        <span className="font-mono text-[11px] text-zinc-500">
                          {new Date(sub.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </section>

          <div
            role="separator"
            aria-orientation="vertical"
            onMouseDown={startHorizontalDrag}
            className="hidden w-2.5 shrink-0 cursor-col-resize items-center justify-center group lg:flex"
          >
            <div className="h-12 w-1 rounded-full bg-border transition group-hover:bg-neon-green" />
          </div>

          <section
            ref={rightPaneRef}
            className="flex min-h-[520px] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface lg:min-h-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-panel/60 px-3.5 py-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select language"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="rounded-lg border border-border bg-panel px-3 py-1.5 font-mono text-xs font-semibold text-white outline-none focus:border-neon-purple"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id}>
                      {lang.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Editor font size"
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-zinc-300 outline-none focus:border-neon-purple"
                >
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}px
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetCode}
                  disabled={Boolean(executingMode)}
                  className="rounded-lg border border-border bg-panel px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:text-white disabled:opacity-50"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={handleRun}
                  disabled={Boolean(executingMode)}
                  title="Run (Ctrl/Cmd + Enter)"
                  className="rounded-lg border border-neon-purple/50 bg-neon-purple/15 px-4 py-1.5 text-xs font-bold text-neon-purple transition hover:bg-neon-purple/25 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {executingMode === 'run' ? 'Running...' : 'Run'}
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={Boolean(executingMode)}
                  title="Submit (Ctrl/Cmd + Shift + Enter)"
                  className="rounded-lg bg-neon-green px-4 py-1.5 text-xs font-bold text-obsidian shadow-neon-green transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {executingMode === 'submit' ? 'Submitting...' : 'Submit'}
                </button>
              </div>
            </div>

            <div className="min-h-[200px] flex-1">
              <Editor
                height="100%"
                language={currentLangMeta.monaco}
                value={code}
                onChange={handleCodeChange}
                onMount={handleEditorMount}
                theme="vs-dark"
                options={{
                  minimap: { enabled: false },
                  fontSize,
                  fontFamily: 'JetBrains Mono, monospace',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: language === 'python' || language === 'cpp' || language === 'java' ? 4 : 2,
                }}
              />
            </div>

            {consoleOpen && (
              <div
                role="separator"
                aria-orientation="horizontal"
                onMouseDown={startVerticalDrag}
                className="flex h-2 cursor-row-resize items-center justify-center border-t border-border bg-panel/40 group"
              >
                <div className="h-0.5 w-12 rounded-full bg-border transition group-hover:bg-neon-purple" />
              </div>
            )}

            <div
              style={consoleOpen ? { height: `${consoleHeightPx}px` } : undefined}
              className="flex shrink-0 flex-col border-t border-border bg-surface"
            >
              <div className="flex items-center justify-between border-b border-border bg-panel/60 px-3 py-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleTab('testcase');
                      setConsoleOpen(true);
                    }}
                    className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition ${
                      consoleTab === 'testcase'
                        ? 'bg-surface text-neon-green'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Testcase
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleTab('result');
                      setConsoleOpen(true);
                    }}
                    className={`rounded-md px-3 py-1 font-mono text-xs font-semibold transition ${
                      consoleTab === 'result'
                        ? 'bg-surface text-neon-purple'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Test Result
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                    Ctrl+Enter Run • Ctrl+Shift+Enter Submit
                  </span>
                  <button
                    type="button"
                    onClick={() => setConsoleOpen((o) => !o)}
                    className="rounded px-2 py-0.5 font-mono text-xs text-zinc-400 hover:bg-panel hover:text-white"
                  >
                    {consoleOpen ? 'Collapse ▾' : 'Console ▴'}
                  </button>
                </div>
              </div>

              {consoleOpen && (
                <div className="flex-1 overflow-y-auto p-3.5">
                  {consoleTab === 'testcase' ? (
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {editableCases.map((tc, idx) => (
                          <div key={idx} className="flex items-center">
                            <button
                              type="button"
                              onClick={() => setActiveInputCaseIdx(idx)}
                              className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold transition ${
                                activeInputCaseIdx === idx
                                  ? 'border border-neon-green/40 bg-panel text-neon-green'
                                  : 'bg-panel/50 text-zinc-400 hover:text-white'
                              }`}
                            >
                              Case {idx + 1}
                              {tc.isCustom ? ' *' : ''}
                            </button>
                            {editableCases.length > 1 && tc.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomCase(idx)}
                                aria-label={`Remove Case ${idx + 1}`}
                                className="ml-1 rounded px-1 font-mono text-xs text-zinc-500 hover:text-red-400"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                        {editableCases.length < 10 && (
                          <button
                            type="button"
                            onClick={handleAddCustomCase}
                            className="rounded-lg border border-dashed border-border px-2.5 py-1 font-mono text-xs text-zinc-400 transition hover:border-neon-purple hover:text-neon-purple"
                          >
                            + Add Case
                          </button>
                        )}
                      </div>

                      {caseInputError && (
                        <div className="mt-2.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300">
                          {caseInputError}
                        </div>
                      )}

                      {activeEditableCase && (
                        <div className="mt-3 space-y-2.5">
                          {problem.params?.map((param) => (
                            <div key={param.name}>
                              <label className="mb-1 flex items-center gap-2 font-mono text-xs text-zinc-400">
                                <span className="font-semibold text-zinc-200">
                                  {param.name}
                                </span>
                                <span className="text-[11px] text-zinc-500">
                                  ({param.type})
                                </span>
                              </label>
                              <input
                                type="text"
                                value={activeEditableCase.rawParams[param.name] ?? ''}
                                onChange={(e) =>
                                  handleParamInputChange(param.name, e.target.value)
                                }
                                className="w-full rounded-lg border border-border bg-panel px-3 py-2 font-mono text-xs text-white outline-none focus:border-neon-green"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : executingMode ? (
                    <div className="flex items-center gap-2.5 py-6 font-mono text-xs text-zinc-300">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-neon-green" />
                      Executing {executingMode === 'submit' ? 'all test cases' : 'visible test cases'} via Judge0...
                    </div>
                  ) : execError ? (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 font-mono text-xs text-red-300">
                      {execError}
                    </div>
                  ) : !execResult ? (
                    <p className="py-6 font-mono text-xs text-zinc-500">
                      Run your solution or click Submit to view test case verdicts.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span
                            className={`text-lg font-bold ${
                              execResult.status === 'ran'
                                ? 'text-zinc-200'
                                : execResult.passed
                                ? 'text-neon-green'
                                : 'text-red-400'
                            }`}
                          >
                            {execResult.status === 'ran'
                              ? `Ran ${execResult.customCount ?? execResult.cases?.length ?? 0} custom case${
                                  (execResult.customCount ?? execResult.cases?.length ?? 0) === 1
                                    ? ''
                                    : 's'
                                }`
                              : STATUS_LABELS[execResult.status] || execResult.status}
                          </span>
                          <span className="font-mono text-xs text-zinc-400">
                            {execResult.status === 'ran'
                              ? `${execResult.runtimeMs} ms`
                              : execResult.mode === 'submit'
                              ? execResult.passed
                                ? `${execResult.passedCount}/${execResult.totalCount} cases passed • Runtime ${execResult.runtimeMs} ms`
                                : `${execResult.passedCount}/${execResult.totalCount} passed`
                              : `${execResult.passedCount}/${execResult.totalCount} passed${
                                  execResult.customCount > 0
                                    ? ` • ${execResult.customCount} custom`
                                    : ''
                                } • ${execResult.runtimeMs} ms`}
                          </span>
                        </div>
                      </div>

                      {(execResult.status === 'compile_error' ||
                        execResult.status === 'compile error') &&
                        execResult.compileError && (
                          <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded-xl border border-red-500/30 bg-obsidian p-3 font-mono text-xs text-red-300">
                            {execResult.compileError}
                          </pre>
                        )}

                      {execResult.mode === 'submit' &&
                        !execResult.passed &&
                        execResult.firstFailure?.isHidden && (
                          <div className="rounded-xl border border-red-500/30 bg-panel px-3.5 py-2.5 font-mono text-xs text-red-300">
                            Failed on a hidden test case ({STATUS_LABELS[execResult.firstFailure.status] || execResult.firstFailure.status}).
                          </div>
                        )}

                      <div className="flex flex-wrap gap-2">
                        {execResult.cases?.map((c) => {
                          const isCustomCase =
                            c.status === 'ran' || c.hasExpected === false;
                          return (
                            <button
                              key={c.index}
                              type="button"
                              onClick={() => setActiveResultIdx(c.index)}
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                                activeResultIdx === c.index
                                  ? 'border-white/40 bg-panel'
                                  : 'border-border bg-panel/50 hover:bg-panel'
                              } ${
                                isCustomCase
                                  ? 'text-zinc-300'
                                  : c.passed
                                  ? 'text-neon-green'
                                  : 'text-red-400'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isCustomCase
                                    ? 'bg-zinc-400'
                                    : c.passed
                                    ? 'bg-neon-green'
                                    : 'bg-red-400'
                                }`}
                              />
                              Case {c.index + 1}
                              {c.isHidden
                                ? ' (Hidden)'
                                : isCustomCase
                                ? ' (Custom)'
                                : ''}
                            </button>
                          );
                        })}
                      </div>

                      {selectedResultCase && (
                        selectedResultCase.isHidden ? (
                          <div className="rounded-xl border border-border bg-panel p-3 font-mono text-xs text-zinc-400">
                            Case {selectedResultCase.index + 1} is hidden —{' '}
                            <span
                              className={
                                selectedResultCase.passed
                                  ? 'text-neon-green'
                                  : 'text-red-400'
                              }
                            >
                              {STATUS_LABELS[selectedResultCase.status] ||
                                selectedResultCase.status}
                            </span>{' '}
                            ({selectedResultCase.runtimeMs} ms). Inputs and expected outputs are not shown.
                          </div>
                        ) : (
                          <div className="space-y-2 rounded-xl border border-border bg-panel p-3 font-mono text-xs">
                            {selectedResultCase.error && (
                              <pre className="whitespace-pre-wrap rounded-lg border border-red-500/30 bg-obsidian p-2.5 text-red-300">
                                {selectedResultCase.error}
                              </pre>
                            )}
                            <div>
                              <span className="text-zinc-500">Input: </span>
                              <span className="break-all text-zinc-200">
                                {formatDisplayValue(selectedResultCase.input)}
                              </span>
                            </div>
                            <div>
                              <span className="text-zinc-500">Output: </span>
                              <span
                                className={
                                  selectedResultCase.status === 'ran' ||
                                  selectedResultCase.hasExpected === false
                                    ? 'text-zinc-200'
                                    : selectedResultCase.passed
                                    ? 'text-neon-green'
                                    : 'text-red-300'
                                }
                              >
                                {formatDisplayValue(selectedResultCase.userOutput)}
                              </span>
                            </div>
                            {selectedResultCase.status !== 'ran' &&
                              selectedResultCase.hasExpected !== false && (
                                <div>
                                  <span className="text-zinc-500">Expected: </span>
                                  <span className="text-neon-green">
                                    {formatDisplayValue(selectedResultCase.expected)}
                                  </span>
                                </div>
                              )}
                            {selectedResultCase.stdout && (
                              <div>
                                <div className="text-zinc-500">Stdout:</div>
                                <pre className="mt-1 whitespace-pre-wrap rounded bg-obsidian/70 p-2 text-zinc-300">
                                  {selectedResultCase.stdout}
                                </pre>
                              </div>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
