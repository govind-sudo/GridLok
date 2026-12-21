import {
  formatCountdownHMS,
  formatSolveDuration,
  getISTDateKey,
  getSecondsUntilISTMidnight,
} from '@config/istTime.js';
import { BADGE_CATALOG, getClassForTopics } from '@config/progression.js';
import Editor from '@monaco-editor/react';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Snowflake,
  Trophy,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios';
import { socket } from '../api/socket';
import AngularCard from '../components/ui/AngularCard';
import { ClassBadge } from '../components/ui/ClassIcon';
import GlowButton from '../components/ui/GlowButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { playSound } from '../utils/sound';
import { getProblemRatingTierColor } from '../utils/tiers';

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

function dailyStorageKey(dateKey, problemId, lang) {
  return `gridlok_daily_${dateKey}_${problemId}_${lang}`;
}

function formatParamValue(val, type) {
  if (type === 'string') return typeof val === 'string' ? val : String(val ?? '');
  return JSON.stringify(val);
}

function parseParamValue(raw, type) {
  if (type === 'string') return raw;
  const trimmed = String(raw).trim();
  if (!trimmed) throw new Error('Value is required');
  const parsed = JSON.parse(trimmed);
  if ((type === 'int' || type === 'long' || type === 'double') && typeof parsed !== 'number') {
    throw new Error(`Expected ${type} number`);
  }
  if (type === 'bool' && typeof parsed !== 'boolean') {
    throw new Error('Expected true or false');
  }
  if ((type === 'int[]' || type === 'string[]' || type === 'int[][]' || type === 'char[]') && !Array.isArray(parsed)) {
    throw new Error(`Expected JSON array for ${type}`);
  }
  return parsed;
}

function formatDisplayValue(val) {
  if (val === undefined) return 'undefined';
  return JSON.stringify(val);
}

function generateShareCardPng({
  username,
  dateKey,
  problemTitle,
  difficulty,
  solveTimeMs,
  wrongSubmissions,
  rank,
  totalSolvers,
  streakCount,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = 920;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 920, 460);
  bg.addColorStop(0, '#090b10');
  bg.addColorStop(0.55, '#111623');
  bg.addColorStop(1, '#1a1030');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 920, 460);

  ctx.strokeStyle = '#00ff88';
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 20, 880, 420);

  ctx.fillStyle = '#00ff88';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`GRIDLOK // DAILY CHALLENGE · ${dateKey} IST`, 52, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(problemTitle, 52, 130);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '20px monospace';
  ctx.fillText(`Operative: ${username}  |  Difficulty: ${difficulty.toUpperCase()}`, 52, 174);

  const boxes = [
    { label: 'RANKING TIME', val: formatSolveDuration(solveTimeMs), color: '#00ff88' },
    { label: 'DAILY RANK', val: rank ? `#${rank} / ${totalSolvers || rank}` : 'SOLVED', color: '#fde047' },
    { label: 'WRONG TRIES', val: String(wrongSubmissions ?? 0), color: '#fb7185' },
    { label: 'DAILY STREAK', val: `${streakCount || 1} DAYS`, color: '#38bdf8' },
  ];

  boxes.forEach((b, idx) => {
    const x = 52 + idx * 208;
    const y = 225;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 192, 125);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, 192, 125);

    ctx.fillStyle = '#71717a';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(b.label, x + 16, y + 36);

    ctx.fillStyle = b.color;
    ctx.font = 'bold 30px monospace';
    ctx.fillText(b.val, x + 16, y + 88);
  });

  ctx.fillStyle = '#71717a';
  ctx.font = '16px monospace';
  ctx.fillText('Lock in. Outcode. Conquer.  •  gridlok.arena/daily', 52, 405);

  const link = document.createElement('a');
  link.download = `gridlok-daily-${dateKey}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function Daily() {
  const { dateKey: routeDateKey } = useParams();
  const { user, refreshUser } = useAuth();
  const { pushToast } = useToast();

  const [dailyData, setDailyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const [language, setLanguage] = useState(user?.preferences?.defaultLanguage || 'javascript');
  const [fontSize, setFontSize] = useState(user?.preferences?.fontSize || 14);
  const [code, setCode] = useState('');

  const [editableCases, setEditableCases] = useState([]);
  const [activeInputCaseIdx, setActiveInputCaseIdx] = useState(0);
  const [caseInputError, setCaseInputError] = useState('');

  const [consoleOpen, setConsoleOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState('testcase');
  const [executingMode, setExecutingMode] = useState(null);
  const [execResult, setExecResult] = useState(null);
  const [execError, setExecError] = useState('');
  const [activeResultIdx, setActiveResultIdx] = useState(0);
  const [solveSummary, setSolveSummary] = useState(null);

  const [countdownSec, setCountdownSec] = useState(() => getSecondsUntilISTMidnight());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [splitRatio, setSplitRatio] = useState(44);
  const [isDragging, setIsDragging] = useState(false);
  const [antiCheatWarning, setAntiCheatWarning] = useState('');

  const splitContainerRef = useRef(null);
  const runRef = useRef(() => {});
  const submitRef = useRef(() => {});
  const blurStartRef = useRef(null);
  const isPracticeAfterEnd = Boolean(routeDateKey);

  const setupEditorForProblem = useCallback((prob, dKey, targetLang) => {
    if (!prob) return;
    const saved = localStorage.getItem(dailyStorageKey(dKey, prob._id, targetLang));
    const starter = prob.starterCode?.[targetLang] || '';
    setCode(saved !== null ? saved : starter);

    const visibleInputs = (prob.visibleTestCases || []).map((vc) => {
      const rawParams = {};
      for (const p of prob.params || []) {
        rawParams[p.name] = formatParamValue(vc.input?.[p.name], p.type);
      }
      return { rawParams, isCustom: false };
    });
    setEditableCases(visibleInputs);
    setActiveInputCaseIdx(0);
    setCaseInputError('');
  }, []);

  const loadDaily = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = routeDateKey ? `/daily/date/${routeDateKey}` : '/daily/today';
      const { data } = await api.get(endpoint);
      setDailyData(data);
      if (data.problem) {
        const prefLang = data.attempt?.language || user?.preferences?.defaultLanguage || 'javascript';
        setLanguage(prefLang);
        setupEditorForProblem(data.problem, data.dateKey, prefLang);
      }
      if (data.attempt?.status === 'solved' && !routeDateKey) {
        setSolveSummary({
          attempt: data.attempt,
          rank: data.rank,
          totalSolvers: data.stats?.solvers || 1,
          streak: data.streak,
          xpEarned: data.attempt.xpAwarded || 0,
          newBadges: data.attempt.badgesAwarded || [],
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load Daily Challenge');
    } finally {
      setLoading(false);
    }
  }, [routeDateKey, setupEditorForProblem, user?.preferences?.defaultLanguage]);

  useEffect(() => {
    loadDaily();
  }, [loadDaily]);

  // Countdown + server-synced elapsed timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSec(getSecondsUntilISTMidnight());
      if (dailyData?.attempt?.startedAt && dailyData.attempt.status === 'started') {
        const started = new Date(dailyData.attempt.startedAt).getTime();
        setElapsedMs(Math.max(0, Date.now() - started));
      } else if (dailyData?.attempt?.solveTimeMs) {
        setElapsedMs(dailyData.attempt.rawDurationMs ?? dailyData.attempt.solveTimeMs);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [dailyData?.attempt]);

  // Live stats update via Socket.io
  useEffect(() => {
    const onStats = (payload) => {
      setDailyData((prev) =>
        prev && payload?.dateKey === prev.dateKey
          ? { ...prev, stats: payload.stats || prev.stats }
          : prev
      );
    };
    const onNewChallenge = () => {
      if (!routeDateKey) {
        loadDaily();
      }
    };
    socket.on('daily:stats_update', onStats);
    socket.on('daily:new_challenge', onNewChallenge);
    return () => {
      socket.off('daily:stats_update', onStats);
      socket.off('daily:new_challenge', onNewChallenge);
    };
  }, [loadDaily, routeDateKey]);

  // Anti-cheat tab switch telemetry during active today challenge
  useEffect(() => {
    const activeToday = Boolean(
      !isPracticeAfterEnd &&
        dailyData?.problem &&
        dailyData?.attempt?.status === 'started'
    );
    if (!activeToday) return undefined;

    const recordLeave = () => {
      if (!blurStartRef.current) blurStartRef.current = Date.now();
    };
    const recordReturn = () => {
      if (!blurStartRef.current) return;
      const durationMs = Math.max(0, Date.now() - blurStartRef.current);
      blurStartRef.current = null;
      setAntiCheatWarning('Daily integrity active: focus switch logged.');
      api
        .post('/daily/anticheat', {
          dateKey: dailyData.dateKey,
          type: 'tab_switch',
          durationMs,
        })
        .catch(() => {});
    };
    const onVis = () => {
      if (document.hidden) recordLeave();
      else recordReturn();
    };
    window.addEventListener('blur', recordLeave);
    window.addEventListener('focus', recordReturn);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', recordLeave);
      window.removeEventListener('focus', recordReturn);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [dailyData?.attempt?.status, dailyData?.dateKey, dailyData?.problem, isPracticeAfterEnd]);

  // Split-pane drag handling
  useEffect(() => {
    if (!isDragging) return undefined;
    const onMove = (e) => {
      if (!splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.min(68, Math.max(28, pct)));
    };
    const onUp = () => setIsDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDragging]);

  const handleStartChallenge = async () => {
    setStarting(true);
    setError('');
    try {
      const { data } = await api.post('/daily/start');
      setDailyData((prev) => ({
        ...prev,
        ...data,
        preview: prev?.preview || {
          _id: data.problem._id,
          number: data.problem.number,
          title: data.problem.title,
          slug: data.problem.slug,
          difficulty: data.problem.difficulty,
          points: data.problem.points,
          class: data.problem.class,
          rating: data.problem.rating,
          topics: data.problem.topics,
        },
      }));
      const prefLang = data.attempt?.language || user?.preferences?.defaultLanguage || 'javascript';
      setLanguage(prefLang);
      setupEditorForProblem(data.problem, data.dateKey, prefLang);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not start challenge');
    } finally {
      setStarting(false);
    }
  };

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    const prob = dailyData?.problem;
    if (!prob) return;
    const saved = localStorage.getItem(dailyStorageKey(dailyData.dateKey, prob._id, nextLang));
    setCode(saved !== null ? saved : prob.starterCode?.[nextLang] || '');
  };

  const handleCodeChange = (val) => {
    const nextCode = val ?? '';
    setCode(nextCode);
    if (dailyData?.problem) {
      localStorage.setItem(
        dailyStorageKey(dailyData.dateKey, dailyData.problem._id, language),
        nextCode
      );
    }
  };

  const handleResetCode = () => {
    if (!dailyData?.problem) return;
    const starter = dailyData.problem.starterCode?.[language] || '';
    setCode(starter);
    localStorage.setItem(
      dailyStorageKey(dailyData.dateKey, dailyData.problem._id, language),
      starter
    );
  };

  const handleAddCustomCase = () => {
    const prob = dailyData?.problem;
    if (!prob || editableCases.length >= 10) return;
    const template = editableCases[editableCases.length - 1];
    const rawParams = {};
    for (const p of prob.params || []) {
      rawParams[p.name] = template?.rawParams?.[p.name] ?? '';
    }
    setEditableCases((prev) => [...prev, { rawParams, isCustom: true }]);
    setActiveInputCaseIdx(editableCases.length);
  };

  const handleRemoveCustomCase = (idx) => {
    setEditableCases((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, i) => i !== idx);
      setActiveInputCaseIdx((curr) => Math.min(curr, next.length - 1));
      return next;
    });
  };

  const buildCustomCasesPayload = () => {
    const prob = dailyData?.problem;
    if (!prob) return [];
    return editableCases.map((tc, idx) => {
      const parsed = {};
      for (const p of prob.params || []) {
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
    const prob = dailyData?.problem;
    if (!prob || executingMode) return;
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
      const { data } = await api.post('/daily/run', {
        language,
        code,
        dateKey: dailyData.dateKey,
        practiceAfterEnd: isPracticeAfterEnd || dailyData.dateKey !== getISTDateKey(),
        customTestCases,
      });
      setExecResult(data);
      const firstFail = data.cases?.findIndex((c) => c.hasExpected !== false && !c.passed);
      setActiveResultIdx(firstFail >= 0 ? firstFail : 0);
    } catch (err) {
      setExecError(err.response?.data?.message || 'Execution failed');
    } finally {
      setExecutingMode(null);
    }
  }, [code, dailyData, editableCases, executingMode, isPracticeAfterEnd, language]);

  const handleSubmit = useCallback(async () => {
    const prob = dailyData?.problem;
    if (!prob || executingMode) return;
    setExecError('');
    setConsoleOpen(true);
    setConsoleTab('result');
    setExecutingMode('submit');

    const dayChangedToPast = dailyData.dateKey !== getISTDateKey();
    const usePracticeMode = isPracticeAfterEnd || dailyData.attempt?.status === 'solved';

    try {
      const { data } = await api.post('/daily/submit', {
        language,
        code,
        dateKey: dailyData.dateKey,
        practiceAfterEnd: usePracticeMode && dayChangedToPast ? true : usePracticeMode && dailyData.practiceAfterEnd ? true : false,
      });
      setExecResult(data);
      const firstFail = data.cases?.findIndex((c) => c.hasExpected !== false && !c.passed);
      setActiveResultIdx(firstFail >= 0 ? firstFail : 0);

      if (data.attempt) {
        setDailyData((prev) => (prev ? { ...prev, attempt: { ...prev.attempt, ...data.attempt } } : prev));
      }

      if (data.passed && !data.practiceAfterEnd) {
        playSound('solve');
        try {
          confetti({ particleCount: 90, spread: 75, origin: { y: 0.65 } });
        } catch {
          // Ignore confetti errors in headless mode
        }
        window.dispatchEvent(new Event('gridlok:daily-solved'));
        refreshUser();
        setSolveSummary({
          attempt: data.attempt,
          rank: data.rank,
          totalSolvers: data.totalSolvers,
          streak: data.streak,
          xpEarned: data.xpEarned,
          newBadges: data.newBadges || [],
          freezeUsed: data.freezeUsed,
          freezeEarned: data.freezeEarned,
        });
        if (data.xpEarned > 0) {
          pushToast({
            type: 'success',
            title: `Daily Solved (+${data.xpEarned} XP)`,
            message: `${data.streak?.current || 1}-day IST streak active!`,
          });
        }
        if (data.newBadges?.length) {
          data.newBadges.forEach((bId) => {
            const meta = BADGE_CATALOG.find((b) => b.id === bId);
            pushToast({
              type: 'badge',
              title: 'Daily Badge Unlocked!',
              message: meta ? `${meta.name} — ${meta.desc}` : bId,
            });
          });
        }
      }
    } catch (err) {
      setExecError(err.response?.data?.message || 'Submission failed');
    } finally {
      setExecutingMode(null);
    }
  }, [code, dailyData, executingMode, isPracticeAfterEnd, language, pushToast, refreshUser]);

  useEffect(() => {
    runRef.current = handleRun;
    submitRef.current = handleSubmit;
  }, [handleRun, handleSubmit]);

  const handleEditorMount = (editorInstance, monaco) => {
    editorInstance.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      runRef.current();
    });
    editorInstance.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => {
        submitRef.current();
      }
    );
    editorInstance.onDidPaste((e) => {
      const model = editorInstance.getModel();
      if (!model || isPracticeAfterEnd || dailyData?.attempt?.status !== 'started') return;
      const pasted = model.getValueInRange(e.range) || '';
      if (pasted.length > 200) {
        setAntiCheatWarning(`Large paste (${pasted.length} chars) logged for daily review.`);
        api
          .post('/daily/anticheat', {
            dateKey: dailyData.dateKey,
            type: 'large_paste',
            length: pasted.length,
          })
          .catch(() => {});
      }
    });
  };

  const problem = dailyData?.problem;
  const preview = dailyData?.preview;
  const attempt = dailyData?.attempt;
  const wrongSubs = attempt?.wrongSubmissions ?? 0;
  const penaltySec = wrongSubs * 30;
  const selectedResultCase = execResult?.cases?.[activeResultIdx] || null;
  const activeEditableCase = editableCases[activeInputCaseIdx] || null;
  const activeMonacoLang = LANGUAGES.find((l) => l.id === language)?.monaco || 'javascript';

  const currentClass = useMemo(() => {
    const src = problem || preview;
    if (!src) return null;
    return getClassForTopics(src.topics || []);
  }, [preview, problem]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 font-mono text-sm text-zinc-400">
        Loading IST Daily Challenge...
      </div>
    );
  }

  if (error && !dailyData) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <AngularCard innerClassName="p-8 text-center">
          <p className="font-mono text-sm text-rose-400">{error}</p>
          <Link to="/" className="mt-4 inline-block font-mono text-xs text-neon-green underline">
            Return Home
          </Link>
        </AngularCard>
      </div>
    );
  }

  // PRE-START GATE: problem statement hidden behind Start Challenge button
  if (!problem) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <AngularCard
          variant="hero"
          tierTheme={{
            border: 'rgba(0, 255, 136, 0.48)',
            glow: 'rgba(0, 255, 136, 0.25)',
          }}
          innerClassName="p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="clip-blade inline-flex items-center gap-1.5 bg-neon-green px-3 py-1 font-display text-xs font-black uppercase text-obsidian">
                <Calendar className="h-3.5 w-3.5" />
                {dailyData?.dateKey} IST
              </span>
              {currentClass && <ClassBadge classId={currentClass.id} />}
              {preview && (
                <span
                  className="rounded border border-white/10 bg-panel px-2.5 py-1 font-mono text-xs font-bold uppercase"
                  style={{ color: getProblemRatingTierColor(preview.rating) }}
                >
                  {preview.difficulty} · ★ {preview.rating}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 font-mono text-xs text-cyan-300">
              <Clock className="h-4 w-4" />
              Reset in <strong>{formatCountdownHMS(countdownSec)}</strong>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-center py-6 text-center">
            <div className="clip-angular-sm flex h-16 w-16 items-center justify-center border border-neon-green/50 bg-neon-green/10 text-neon-green shadow-neon-green">
              <Lock className="h-7 w-7" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
              #{preview?.number} · {preview?.title}
            </h1>
            <p className="mt-2 max-w-lg text-sm text-zinc-400">
              The problem statement stays sealed until you start. Your server timer begins the moment you click Start Challenge.
            </p>

            <div className="mt-6 grid w-full max-w-xl gap-3 text-left font-mono text-xs sm:grid-cols-3">
              <div className="clip-angular-sm border border-white/10 bg-panel/70 p-3">
                <div className="text-zinc-500">RANKING FORMULA</div>
                <div className="mt-1 font-bold text-zinc-200">Elapsed + 30s / wrong</div>
              </div>
              <div className="clip-angular-sm border border-white/10 bg-panel/70 p-3">
                <div className="text-zinc-500">LIVE STATS</div>
                <div className="mt-1 font-bold text-neon-green">
                  {dailyData?.stats?.participants ?? 0} entered · {dailyData?.stats?.solvers ?? 0} solved
                </div>
              </div>
              <div className="clip-angular-sm border border-white/10 bg-panel/70 p-3">
                <div className="text-zinc-500">YOUR STREAK</div>
                <div className="mt-1 inline-flex items-center gap-1.5 font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" />
                  {dailyData?.streak?.current ?? 0}d (Freezes: {dailyData?.streak?.freezes ?? 0})
                </div>
              </div>
            </div>

            {error && <p className="mt-4 font-mono text-xs text-rose-400">{error}</p>}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <GlowButton size="lg" onClick={handleStartChallenge} disabled={starting}>
                <Play className="h-4 w-4" />
                {starting ? 'Unlocking Challenge...' : 'Start Challenge'}
              </GlowButton>
              <Link to="/daily/leaderboard">
                <GlowButton variant="ghost" size="lg">
                  <Trophy className="h-4 w-4 text-amber-300" />
                  Daily Leaderboard
                </GlowButton>
              </Link>
            </div>
          </div>
        </AngularCard>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col overflow-hidden">
      {/* Daily Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-obsidian/95 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="clip-blade inline-flex items-center gap-1.5 bg-neon-green px-2.5 py-0.5 font-display text-[10px] font-black uppercase text-obsidian">
            <Calendar className="h-3 w-3" />
            {dailyData.dateKey} IST
          </span>
          {isPracticeAfterEnd && (
            <span className="rounded border border-amber-400/50 bg-amber-400/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-300">
              Practice After End (Unranked)
            </span>
          )}
          <span className="font-hud text-sm font-bold uppercase text-white">
            #{problem.number} · {problem.title}
          </span>
          {currentClass && <ClassBadge classId={currentClass.id} compact />}
          <span
            className="font-mono text-xs font-bold"
            style={{ color: getProblemRatingTierColor(problem.rating) }}
          >
            ★ {problem.rating}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono text-xs">
          {!isPracticeAfterEnd && (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-neon-green">
                <Clock className="h-3.5 w-3.5" />
                Timer: <strong>{formatSolveDuration(elapsedMs)}</strong>
              </span>
              {wrongSubs > 0 && (
                <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-300">
                  +{penaltySec}s ({wrongSubs} wrong)
                </span>
              )}
              <span className="text-zinc-400">
                Reset: <strong className="text-cyan-300">{formatCountdownHMS(countdownSec)}</strong>
              </span>
            </div>
          )}

          <span className="hidden items-center gap-1.5 text-amber-300 sm:inline-flex">
            <Flame className="h-3.5 w-3.5" />
            {dailyData?.streak?.current ?? 0}d
            {(dailyData?.streak?.freezes ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-sky-300">
                <Snowflake className="h-3 w-3" />
                {dailyData.streak.freezes}
              </span>
            )}
          </span>

          <Link
            to="/daily/leaderboard"
            className="clip-angular-sm inline-flex items-center gap-1.5 border border-white/15 bg-panel px-3 py-1 font-mono text-xs font-bold text-amber-300 hover:border-amber-400/50"
          >
            <Trophy className="h-3.5 w-3.5" />
            Leaderboard
          </Link>
        </div>
      </div>

      {/* Solved Banner + Share Card */}
      {solveSummary && !isPracticeAfterEnd && (
        <div className="border-b border-neon-green/40 bg-gradient-to-r from-emerald-950/70 via-panel to-purple-950/60 px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-neon-green">
                <CheckCircle2 className="h-5 w-5" />
                <span className="font-display text-sm font-black uppercase tracking-wider">
                  Daily Challenge Solved!
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-200">
                <span>
                  Ranking Time: <strong className="text-neon-green">{formatSolveDuration(solveSummary.attempt?.solveTimeMs)}</strong>
                </span>
                {solveSummary.rank && (
                  <span>
                    Rank: <strong className="text-amber-300">#{solveSummary.rank}</strong> / {solveSummary.totalSolvers}
                  </span>
                )}
                <span>
                  Streak: <strong className="text-amber-300">{solveSummary.streak?.current ?? 1}d</strong>
                  {solveSummary.freezeEarned && ' (+1 Freeze Earned!)'}
                  {solveSummary.freezeUsed && ' (Freeze saved yesterday!)'}
                </span>
                {solveSummary.xpEarned > 0 && (
                  <span className="text-purple-300">+{solveSummary.xpEarned} XP</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <GlowButton
                size="sm"
                variant="purple"
                onClick={() =>
                  generateShareCardPng({
                    username: user?.username || 'Player',
                    dateKey: dailyData.dateKey,
                    problemTitle: problem.title,
                    difficulty: problem.difficulty,
                    solveTimeMs: solveSummary.attempt?.solveTimeMs,
                    wrongSubmissions: solveSummary.attempt?.wrongSubmissions,
                    rank: solveSummary.rank,
                    totalSolvers: solveSummary.totalSolvers,
                    streakCount: solveSummary.streak?.current ?? 1,
                  })
                }
              >
                <Download className="h-3.5 w-3.5" />
                Share Card
              </GlowButton>
              <Link to="/daily/leaderboard">
                <GlowButton size="sm" variant="green">
                  <Trophy className="h-3.5 w-3.5" />
                  View Ranks
                </GlowButton>
              </Link>
            </div>
          </div>
        </div>
      )}

      {antiCheatWarning && (
        <div className="flex items-center justify-between border-b border-amber-500/40 bg-amber-500/10 px-4 py-1.5 font-mono text-xs text-amber-300">
          <span className="inline-flex items-center gap-2">
            <ShieldAlert className="h-3.5 w-3.5" />
            {antiCheatWarning}
          </span>
          <button
            type="button"
            onClick={() => setAntiCheatWarning('')}
            className="text-zinc-400 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* Split-pane Problem + Editor */}
      <div
        ref={splitContainerRef}
        className="flex min-h-0 flex-1 flex-col lg:flex-row"
      >
        {/* Left: Problem Statement (copy blocked during active ranked attempt) */}
        <div
          style={{ width: typeof window !== 'undefined' && window.innerWidth >= 1024 ? `${splitRatio}%` : '100%' }}
          onCopy={(e) => {
            if (!isPracticeAfterEnd && attempt?.status === 'started') e.preventDefault();
          }}
          className={`flex min-h-0 flex-col overflow-y-auto border-b border-border bg-surface p-5 lg:border-b-0 ${
            !isPracticeAfterEnd && attempt?.status === 'started' ? 'select-none' : ''
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${
                problem.difficulty === 'hard'
                  ? 'bg-rose-500/15 text-rose-400'
                  : problem.difficulty === 'medium'
                    ? 'bg-amber-400/15 text-amber-300'
                    : 'bg-neon-green/15 text-neon-green'
              }`}
            >
              {problem.difficulty}
            </span>
            <span className="font-mono text-xs text-zinc-400">
              <Users className="mr-1 inline h-3.5 w-3.5 text-neon-purple" />
              {dailyData?.stats?.participants ?? 0} participants · {dailyData?.stats?.solvers ?? 0} solvers
            </span>
          </div>

          <h2 className="mt-2 font-display text-2xl font-black text-white">
            #{problem.number} · {problem.title}
          </h2>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {problem.topics?.map((t) => (
              <span
                key={t}
                className="rounded-full border border-border bg-panel px-2.5 py-0.5 font-mono text-[11px] text-zinc-400"
              >
                {t}
              </span>
            ))}
          </div>

          <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
            {problem.description}
          </div>

          <div className="mt-6 space-y-3">
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
              Examples
            </h3>
            {problem.examples?.map((ex, i) => (
              <div key={i} className="rounded-xl border border-border bg-panel p-3.5 font-mono text-xs">
                <div className="text-zinc-500">Example {i + 1}</div>
                <div className="mt-1.5 text-zinc-200">
                  <span className="text-zinc-500">Input: </span>
                  {ex.input}
                </div>
                <div className="mt-1 text-zinc-200">
                  <span className="text-zinc-500">Output: </span>
                  <span className="text-neon-green">{ex.output}</span>
                </div>
                {ex.explanation && (
                  <div className="mt-1.5 font-sans text-zinc-400">{ex.explanation}</div>
                )}
              </div>
            ))}
          </div>

          {problem.constraints?.length > 0 && (
            <div className="mt-6">
              <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                Constraints
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-zinc-400">
                {problem.constraints.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Drag Divider */}
        <div
          onMouseDown={() => setIsDragging(true)}
          className="hidden w-1.5 cursor-col-resize bg-border transition hover:bg-neon-green/60 lg:block"
        />

        {/* Right: Editor + Console */}
        <div className="flex min-h-0 flex-1 flex-col bg-obsidian">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2">
            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs font-semibold text-white outline-none focus:border-neon-green"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>

              <select
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="rounded-lg border border-border bg-panel px-2 py-1.5 font-mono text-xs text-zinc-300 outline-none"
              >
                {FONT_SIZES.map((s) => (
                  <option key={s} value={s}>
                    {s}px
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleResetCode}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-panel px-2.5 py-1.5 font-mono text-xs text-zinc-300 hover:border-white/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            <div className="flex items-center gap-2">
              <GlowButton
                size="sm"
                variant="purple"
                onClick={handleRun}
                disabled={Boolean(executingMode)}
              >
                <Play className="h-3.5 w-3.5" />
                {executingMode === 'run' ? 'Running...' : 'Run'}
              </GlowButton>
              <GlowButton
                size="sm"
                variant="green"
                onClick={handleSubmit}
                disabled={Boolean(executingMode)}
              >
                <Send className="h-3.5 w-3.5" />
                {executingMode === 'submit'
                  ? 'Submitting...'
                  : attempt?.status === 'solved' && !isPracticeAfterEnd
                    ? 'Practice Submit'
                    : 'Submit'}
              </GlowButton>
            </div>
          </div>

          <div
            className="min-h-0 flex-1"
            onContextMenu={(e) => {
              if (!isPracticeAfterEnd && attempt?.status === 'started') e.preventDefault();
            }}
          >
            <Editor
              height="100%"
              language={activeMonacoLang}
              value={code}
              onChange={handleCodeChange}
              onMount={handleEditorMount}
              theme="vs-dark"
              options={{
                fontSize,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                contextmenu: isPracticeAfterEnd || attempt?.status !== 'started',
              }}
            />
          </div>

          {/* Bottom Console */}
          <div className={`flex flex-col border-t border-border bg-surface ${consoleOpen ? 'h-64' : 'h-10'}`}>
            <div className="flex items-center justify-between border-b border-border px-4 py-1.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConsoleTab('testcase');
                    setConsoleOpen(true);
                  }}
                  className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                    consoleTab === 'testcase' ? 'bg-panel text-neon-green' : 'text-zinc-400 hover:text-white'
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
                  className={`rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                    consoleTab === 'result' ? 'bg-panel text-neon-purple' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Test Result
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConsoleOpen((o) => !o)}
                className="font-mono text-xs text-zinc-400 hover:text-white"
              >
                {consoleOpen ? 'Collapse ▾' : 'Expand ▴'}
              </button>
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
                            className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold ${
                              activeInputCaseIdx === idx
                                ? 'border border-neon-green/40 bg-panel text-neon-green'
                                : 'bg-panel/50 text-zinc-400 hover:text-white'
                            }`}
                          >
                            Case {idx + 1}
                            {tc.isCustom ? ' *' : ''}
                          </button>
                          {tc.isCustom && editableCases.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomCase(idx)}
                              className="ml-1 text-xs text-zinc-500 hover:text-red-400"
                              title="Remove custom case"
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
                          className="rounded-lg border border-dashed border-border px-2.5 py-1 font-mono text-xs text-zinc-400 hover:border-neon-purple hover:text-neon-purple"
                        >
                          + Add Case
                        </button>
                      )}
                    </div>

                    {caseInputError && (
                      <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300">
                        {caseInputError}
                      </div>
                    )}

                    {activeEditableCase && (
                      <div className="mt-3 space-y-2">
                        {problem.params?.map((param) => (
                          <div key={param.name}>
                            <label className="mb-1 flex items-center gap-2 font-mono text-xs text-zinc-400">
                              <span className="font-semibold text-zinc-200">{param.name}</span>
                              <span className="text-[11px] text-zinc-500">({param.type})</span>
                            </label>
                            <input
                              type="text"
                              value={activeEditableCase.rawParams[param.name] ?? ''}
                              onChange={(e) => {
                                const v = e.target.value;
                                setCaseInputError('');
                                setEditableCases((prev) =>
                                  prev.map((c, idx) =>
                                    idx === activeInputCaseIdx
                                      ? { ...c, rawParams: { ...c.rawParams, [param.name]: v } }
                                      : c
                                  )
                                );
                              }}
                              className="w-full rounded-lg border border-border bg-panel px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-neon-green"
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
                    <AlertTriangle className="mr-1.5 inline h-4 w-4" />
                    {execError}
                  </div>
                ) : !execResult ? (
                  <p className="py-6 font-mono text-xs text-zinc-500">
                    Run or Submit your code to inspect verdicts.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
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
                              (execResult.customCount ?? execResult.cases?.length ?? 0) === 1 ? '' : 's'
                            }`
                          : STATUS_LABELS[execResult.status] || execResult.status}
                      </span>
                      <span className="font-mono text-xs text-zinc-400">
                        {execResult.status === 'ran'
                          ? `${execResult.runtimeMs} ms`
                          : `${execResult.passedCount}/${execResult.totalCount} passed${
                              execResult.customCount > 0 ? ` • ${execResult.customCount} custom` : ''
                            } • ${execResult.runtimeMs} ms`}
                      </span>
                    </div>

                    {(execResult.status === 'compile_error' || execResult.status === 'compile error') &&
                      execResult.compileError && (
                        <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-xl border border-red-500/30 bg-obsidian p-3 font-mono text-xs text-red-300">
                          {execResult.compileError}
                        </pre>
                      )}

                    <div className="flex flex-wrap gap-2">
                      {execResult.cases?.map((c) => {
                        const isCustom = c.status === 'ran' || c.hasExpected === false;
                        return (
                          <button
                            key={c.index}
                            type="button"
                            onClick={() => setActiveResultIdx(c.index)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold ${
                              activeResultIdx === c.index
                                ? 'border-white/40 bg-panel'
                                : 'border-border bg-panel/50'
                            } ${
                              isCustom ? 'text-zinc-300' : c.passed ? 'text-neon-green' : 'text-red-400'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isCustom ? 'bg-zinc-400' : c.passed ? 'bg-neon-green' : 'bg-red-400'
                              }`}
                            />
                            Case {c.index + 1}
                            {c.isHidden ? ' (Hidden)' : isCustom ? ' (Custom)' : ''}
                          </button>
                        );
                      })}
                    </div>

                    {selectedResultCase &&
                      (selectedResultCase.isHidden ? (
                        <div className="rounded-xl border border-border bg-panel p-3 font-mono text-xs text-zinc-400">
                          Case {selectedResultCase.index + 1} is hidden —{' '}
                          <span className={selectedResultCase.passed ? 'text-neon-green' : 'text-red-400'}>
                            {STATUS_LABELS[selectedResultCase.status] || selectedResultCase.status}
                          </span>{' '}
                          ({selectedResultCase.runtimeMs} ms).
                        </div>
                      ) : (
                        <div className="space-y-1.5 rounded-xl border border-border bg-panel p-3 font-mono text-xs">
                          {selectedResultCase.error && (
                            <pre className="whitespace-pre-wrap rounded-lg border border-red-500/30 bg-obsidian p-2 text-red-300">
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
                              <span className="text-zinc-500">Stdout:</span>
                              <pre className="mt-1 whitespace-pre-wrap rounded bg-obsidian/70 p-2 text-zinc-300">
                                {selectedResultCase.stdout}
                              </pre>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
