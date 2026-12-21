import { BADGE_CATALOG } from '@config/progression.js';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Play, RotateCcw, Send, Sparkles, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import confetti from 'canvas-confetti';
import api from '../api/axios';
import { ensureSocketConnected, socket } from '../api/socket';
import InMatchHud from '../components/match/InMatchHud';
import MatchFoundSplash from '../components/match/MatchFoundSplash';
import MatchResultView from '../components/match/MatchResultView';
import AngularCard from '../components/ui/AngularCard';
import { ClassBadge, DifficultyIntensity } from '../components/ui/ClassIcon';
import GlowButton from '../components/ui/GlowButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { playSound } from '../utils/sound';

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

const REASON_LABELS = {
  'all-solved': 'All problems solved',
  timeout: 'Time expired',
  forfeit: 'Opponent forfeited (disconnect timeout)',
  draw: 'Match ended in a draw',
};

function matchCodeKey(matchId, problemId, lang) {
  return `gridlok_match_${matchId}_${problemId}_${lang}`;
}

function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

function formatSolveMs(ms) {
  if (ms === null || ms === undefined) return '—';
  return formatClock(Math.round(ms / 1000));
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

export default function Match() {
  const { matchId: routeMatchId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, refreshUser, updatePreferences } = useAuth();
  const { pushToast } = useToast();
  const prefersReduced = useReducedMotion();
  const [solveBurst, setSolveBurst] = useState(null);

  const [matchState, setMatchState] = useState(
    () => location.state?.foundPayload || null
  );
  const [loadingState, setLoadingState] = useState(!location.state?.foundPayload);
  const [errorMsg, setErrorMsg] = useState('');

  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [preCountdown, setPreCountdown] = useState(3);
  const [remainingSec, setRemainingSec] = useState(0);
  const [oppDisconnectSec, setOppDisconnectSec] = useState(null);
  const [oppToast, setOppToast] = useState('');
  const [antiCheatWarning, setAntiCheatWarning] = useState('');
  const [tabSwitchCount, setTabSwitchCount] = useState(0);

  const [language, setLanguage] = useState(
    () => user?.preferences?.defaultLanguage || 'javascript'
  );
  const [code, setCode] = useState('');
  const [fontSize, setFontSize] = useState(
    () => user?.preferences?.fontSize || 14
  );

  const soundEnabled = user?.preferences?.soundEnabled ?? true;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const warned30Ref = useRef(false);
  const confettiFiredRef = useRef(false);
  const blurStartRef = useRef(null);

  const [consoleTab, setConsoleTab] = useState('testcase');
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [editableCases, setEditableCases] = useState([]);
  const [activeInputCaseIdx, setActiveInputCaseIdx] = useState(0);
  const [caseInputError, setCaseInputError] = useState('');

  const [executingMode, setExecutingMode] = useState(null);
  const [execError, setExecError] = useState('');
  const [execResult, setExecResult] = useState(null);
  const [activeResultIdx, setActiveResultIdx] = useState(0);

  const [leftWidthPct, setLeftWidthPct] = useState(44);
  const [consoleHeightPx, setConsoleHeightPx] = useState(240);
  const splitRef = useRef(null);
  const rightRef = useRef(null);
  const runRef = useRef(null);
  const submitRef = useRef(null);

  const applyProblemSetup = useCallback((mId, prob, lang) => {
    if (!prob) return;
    const saved = localStorage.getItem(matchCodeKey(mId, prob._id, lang));
    setCode(saved !== null ? saved : prob.starterCode?.[lang] || '');
    const initialCases = (prob.visibleTestCases || []).map((tc) => {
      const rawParams = {};
      for (const p of prob.params || []) {
        rawParams[p.name] = formatParamValue(tc.input?.[p.name], p.type);
      }
      return { rawParams, isCustom: false };
    });
    setEditableCases(initialCases);
    setActiveInputCaseIdx(0);
    setCaseInputError('');
  }, []);

  useEffect(() => {
    if (!routeMatchId) {
      api
        .get('/matches/active')
        .then((res) => {
          if (res.data.match?.matchId) {
            navigate(`/match/${res.data.match.matchId}`, { replace: true });
          } else {
            setLoadingState(false);
          }
        })
        .catch(() => setLoadingState(false));
      return;
    }

    let cancelled = false;
    const syncMatch = () => {
      socket.emit('match:sync', { matchId: routeMatchId });
    };

    ensureSocketConnected()
      .then(() => {
        if (!cancelled) syncMatch();
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err?.message || 'Unable to connect to match room');
          setLoadingState(false);
        }
      });

    socket.on('connect', syncMatch);

    return () => {
      cancelled = true;
      socket.off('connect', syncMatch);
    };
  }, [navigate, routeMatchId]);

  useEffect(() => {
    const syncOffset = (serverNow) => {
      if (typeof serverNow === 'number') {
        setServerOffsetMs(serverNow - Date.now());
      }
    };

    const onMatchState = (state) => {
      syncOffset(state.serverNow);
      setMatchState(state);
      setLoadingState(false);
      setErrorMsg('');
      if (state.status === 'active' && state.currentProblem) {
        applyProblemSetup(state.matchId, state.currentProblem, language);
      }
    };

    const onMatchStart = (state) => {
      syncOffset(state.serverNow);
      setMatchState(state);
      setLoadingState(false);
      setExecResult(null);
      setExecError('');
      warned30Ref.current = false;
      confettiFiredRef.current = false;
      playSound('matchStart', soundEnabledRef.current);
      if (state.currentProblem) {
        applyProblemSetup(state.matchId, state.currentProblem, language);
      }
    };

    const onRunResult = (data) => {
      setExecutingMode(null);
      setExecError('');
      setExecResult(data);
      const failIdx = data.cases?.findIndex((c) => c.hasExpected !== false && !c.passed);
      setActiveResultIdx(failIdx >= 0 ? failIdx : 0);
    };

    const onSubmitResult = (data) => {
      setExecutingMode(null);
      setExecError('');
      setExecResult(data);
      const failIdx = data.cases?.findIndex((c) => c.hasExpected !== false && !c.passed);
      setActiveResultIdx(failIdx >= 0 ? failIdx : 0);

      setMatchState((prev) => {
        if (!prev) return prev;
        const nextState = {
          ...prev,
          firstBloodSlot: data.firstBloodSlot ?? prev.firstBloodSlot,
          players: data.players || prev.players,
          currentProblemIndex:
            data.nextProblemIndex !== undefined
              ? data.nextProblemIndex
              : prev.currentProblemIndex,
          currentProblem: data.nextProblem || (data.passed ? null : prev.currentProblem),
        };
        return nextState;
      });

      if (data.passed) {
        playSound('solve', soundEnabledRef.current);
        setSolveBurst({
          firstBlood: Boolean(data.isFirstBloodNow),
          xpEarned: data.xpEarned || 0,
          label: data.nextProblem
            ? `Problem Cracked! Unlocked #${data.nextProblemIndex + 1}`
            : 'All Problems Solved!',
        });
        setTimeout(() => setSolveBurst(null), 3200);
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
      }
      if (data.passed && data.nextProblem && routeMatchId) {
        applyProblemSetup(routeMatchId, data.nextProblem, language);
        setConsoleTab('testcase');
        setOppToast(`Solved! Unlocked Problem #${data.nextProblemIndex + 1}`);
        setTimeout(() => setOppToast(''), 3000);
      }
    };

    const onOpponentProgress = ({ players, firstBloodSlot, message }) => {
      setMatchState((prev) =>
        prev
          ? {
              ...prev,
              players,
              firstBloodSlot: firstBloodSlot !== undefined ? firstBloodSlot : prev.firstBloodSlot,
            }
          : prev
      );
      if (message) {
        setOppToast(message);
        setTimeout(() => setOppToast(''), 3500);
      }
    };

    const onOpponentDisconnected = ({ reconnectDeadlineMs }) => {
      setMatchState((prev) =>
        prev ? { ...prev, opponentDisconnectDeadline: reconnectDeadlineMs } : prev
      );
    };

    const onOpponentReconnected = () => {
      setMatchState((prev) =>
        prev ? { ...prev, opponentDisconnectDeadline: null } : prev
      );
      setOppDisconnectSec(null);
      setOppToast('Opponent reconnected');
      setTimeout(() => setOppToast(''), 3000);
    };

    const onMatchEnd = (payload) => {
      syncOffset(payload.serverNow);
      setExecutingMode(null);
      setMatchState(payload);
      refreshUser();

      const slot = payload.players?.[0]?.userId === user?.id ? 0 : 1;
      const won =
        payload.winnerSlot !== null &&
        payload.winnerSlot !== undefined &&
        payload.winnerSlot === slot;

      if (won) {
        playSound('victory', soundEnabledRef.current);
        if (!confettiFiredRef.current) {
          confettiFiredRef.current = true;
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#00ff88', '#a855f7', '#ffffff'],
          });
        }
      } else if (payload.winnerSlot !== null && payload.winnerSlot !== undefined) {
        playSound('defeat', soundEnabledRef.current);
      }
    };

    const onMatchError = ({ message }) => {
      setExecutingMode(null);
      setExecError(message || 'Match error');
      if (!matchState) {
        setErrorMsg(message || 'Could not load match');
        setLoadingState(false);
      }
    };

    socket.on('match:state', onMatchState);
    socket.on('match:start', onMatchStart);
    socket.on('match:run_result', onRunResult);
    socket.on('match:submit_result', onSubmitResult);
    socket.on('match:opponent_progress', onOpponentProgress);
    socket.on('match:opponent_disconnected', onOpponentDisconnected);
    socket.on('match:opponent_reconnected', onOpponentReconnected);
    socket.on('match:end', onMatchEnd);
    socket.on('match:error', onMatchError);

    return () => {
      socket.off('match:state', onMatchState);
      socket.off('match:start', onMatchStart);
      socket.off('match:run_result', onRunResult);
      socket.off('match:submit_result', onSubmitResult);
      socket.off('match:opponent_progress', onOpponentProgress);
      socket.off('match:opponent_disconnected', onOpponentDisconnected);
      socket.off('match:opponent_reconnected', onOpponentReconnected);
      socket.off('match:end', onMatchEnd);
      socket.off('match:error', onMatchError);
    };
  }, [applyProblemSetup, language, matchState, pushToast, refreshUser, routeMatchId, user?.id]);

  useEffect(() => {
    const isRatedActive = Boolean(matchState?.isRated && matchState?.status === 'active');
    if (!isRatedActive || !matchState?.matchId) return;

    const recordLeave = () => {
      if (!blurStartRef.current) {
        blurStartRef.current = Date.now();
      }
    };

    const recordReturn = () => {
      if (!blurStartRef.current) return;
      const durationMs = Math.max(0, Date.now() - blurStartRef.current);
      blurStartRef.current = null;
      setTabSwitchCount((c) => {
        const next = c + 1;
        setAntiCheatWarning(
          `Rated integrity check: please keep focus on this tab (${next} switch${next === 1 ? '' : 'es'} logged).`
        );
        return next;
      });
      socket.emit('match:anticheat_event', {
        matchId: matchState.matchId,
        type: 'tab_switch',
        timestamp: Date.now(),
        durationMs,
      });
    };

    const onVisibilityChange = () => {
      if (document.hidden) recordLeave();
      else recordReturn();
    };

    window.addEventListener('blur', recordLeave);
    window.addEventListener('focus', recordReturn);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('blur', recordLeave);
      window.removeEventListener('focus', recordReturn);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [matchState?.isRated, matchState?.matchId, matchState?.status]);

  useEffect(() => {
    if (!matchState) return;
    const tick = () => {
      const serverNow = Date.now() + serverOffsetMs;
      if (matchState.status === 'waiting' && matchState.preMatchEndsAt) {
        const left = Math.max(
          1,
          Math.ceil((matchState.preMatchEndsAt - serverNow) / 1000)
        );
        setPreCountdown(left);
      } else if (matchState.status === 'active' && matchState.endsAt) {
        const endMs = new Date(matchState.endsAt).getTime();
        const rem = Math.max(0, Math.ceil((endMs - serverNow) / 1000));
        setRemainingSec(rem);
        if (rem > 0 && rem <= 30 && !warned30Ref.current) {
          warned30Ref.current = true;
          playSound('tick30', soundEnabledRef.current);
        }
      }

      if (matchState.opponentDisconnectDeadline) {
        const dLeft = Math.max(
          0,
          Math.ceil((matchState.opponentDisconnectDeadline - serverNow) / 1000)
        );
        setOppDisconnectSec(dLeft);
      } else {
        setOppDisconnectSec(null);
      }
    };

    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [matchState, serverOffsetMs]);

  const handleLanguageChange = (nextLang) => {
    setLanguage(nextLang);
    if (matchState?.currentProblem && matchState?.matchId) {
      const saved = localStorage.getItem(
        matchCodeKey(matchState.matchId, matchState.currentProblem._id, nextLang)
      );
      setCode(
        saved !== null ? saved : matchState.currentProblem.starterCode?.[nextLang] || ''
      );
    }
  };

  const handleCodeChange = (val) => {
    const next = val ?? '';
    setCode(next);
    if (matchState?.matchId && matchState?.currentProblem?._id) {
      localStorage.setItem(
        matchCodeKey(matchState.matchId, matchState.currentProblem._id, language),
        next
      );
    }
  };

  const handleResetCode = () => {
    if (!matchState?.currentProblem) return;
    const starter = matchState.currentProblem.starterCode?.[language] || '';
    setCode(starter);
    localStorage.setItem(
      matchCodeKey(matchState.matchId, matchState.currentProblem._id, language),
      starter
    );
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
    const prob = matchState?.currentProblem;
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

  const handleRun = useCallback(() => {
    const prob = matchState?.currentProblem;
    if (!prob || executingMode) return;
    setCaseInputError('');
    setExecError('');

    let customTestCases;
    try {
      customTestCases = editableCases.map((tc, idx) => {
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
    } catch (err) {
      setConsoleOpen(true);
      setConsoleTab('testcase');
      setCaseInputError(err.message);
      return;
    }

    setConsoleOpen(true);
    setConsoleTab('result');
    setExecutingMode('run');
    socket.emit('match:run', {
      matchId: matchState.matchId,
      language,
      code,
      customTestCases,
    });
  }, [code, editableCases, executingMode, language, matchState]);

  const handleSubmit = useCallback(() => {
    if (!matchState?.currentProblem || executingMode) return;
    setExecError('');
    setConsoleOpen(true);
    setConsoleTab('result');
    setExecutingMode('submit');
    socket.emit('match:submit', {
      matchId: matchState.matchId,
      language,
      code,
    });
  }, [code, executingMode, language, matchState]);

  useEffect(() => {
    runRef.current = handleRun;
    submitRef.current = handleSubmit;
  }, [handleRun, handleSubmit]);

  const isRatedMatchRef = useRef(false);
  const matchIdRef = useRef(null);
  isRatedMatchRef.current = Boolean(matchState?.isRated && matchState?.status === 'active');
  matchIdRef.current = matchState?.matchId || null;

  const handleEditorMount = (editorInstance, monaco) => {
    editorInstance.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
      () => runRef.current?.()
    );
    editorInstance.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => submitRef.current?.()
    );
    editorInstance.onDidPaste((e) => {
      if (!isRatedMatchRef.current || !matchIdRef.current) return;
      const model = editorInstance.getModel();
      const pasted = model ? model.getValueInRange(e.range) : '';
      if (pasted.length > 200) {
        setAntiCheatWarning(
          `Large paste detected (${pasted.length} chars) — logged for rated review.`
        );
        socket.emit('match:anticheat_event', {
          matchId: matchIdRef.current,
          type: 'large_paste',
          timestamp: Date.now(),
          length: pasted.length,
        });
      }
    });
  };

  const startHorizontalDrag = (e) => {
    e.preventDefault();
    const el = splitRef.current;
    if (!el) return;
    const onMove = (ev) => {
      const rect = el.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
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
    const el = rightRef.current;
    if (!el) return;
    const onMove = (ev) => {
      const rect = el.getBoundingClientRect();
      const h = rect.bottom - ev.clientY;
      setConsoleHeightPx(Math.min(rect.height - 180, Math.max(140, h)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (loadingState) {
    return (
      <div className="flex min-h-[calc(100vh-5rem)] items-center justify-center px-4">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-5 py-3.5 font-mono text-sm text-zinc-300">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-neon-green" />
          Syncing match room...
        </div>
      </div>
    );
  }

  if (!routeMatchId || errorMsg || !matchState) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg items-center justify-center px-4">
        <div className="w-full rounded-2xl border border-border bg-surface p-8 text-center">
          <h1 className="text-2xl font-bold text-white">No Active Match</h1>
          <p className="mt-2 text-sm text-zinc-400">
            {errorMsg || 'Join a ranked queue in the Lobby to start a 1v1 duel.'}
          </p>
          <Link
            to="/lobby"
            className="mt-6 inline-block rounded-xl bg-neon-green px-6 py-3 text-sm font-bold text-obsidian shadow-neon-green transition hover:brightness-110"
          >
            Go to Lobby
          </Link>
        </div>
      </div>
    );
  }

  const viewerSlot =
    matchState.players?.[0]?.userId === user?.id ? 0 : 1;
  const oppSlot = viewerSlot === 0 ? 1 : 0;
  const me = matchState.players?.[viewerSlot] || {};
  const opp = matchState.players?.[oppSlot] || {};

  if (matchState.status === 'waiting') {
    return (
      <MatchFoundSplash
        matchState={matchState}
        me={me}
        opp={opp}
        preCountdown={preCountdown}
        soundEnabled={soundEnabled}
      />
    );
  }

  if (matchState.status === 'finished') {
    return (
      <MatchResultView
        matchState={matchState}
        viewerSlot={viewerSlot}
        oppSlot={oppSlot}
        me={me}
        opp={opp}
        reasonLabel={REASON_LABELS[matchState.resultReason] || matchState.resultReason}
        soundEnabled={soundEnabled}
      />
    );
  }

  const prob = matchState.currentProblem;
  const totalProblems = matchState.totalProblems || 4;
  const curIdx = matchState.currentProblemIndex ?? 0;
  const currentLangMeta =
    LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
  const selectedResultCase = execResult?.cases?.[activeResultIdx] || null;
  const activeEditableCase = editableCases[activeInputCaseIdx] || null;
  const isDangerTime = remainingSec <= 30;

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-3 px-4 py-3 sm:px-6 lg:h-[calc(100vh-4rem)]">
      {/* Last 30s Red Vignette Pulse */}
      {isDangerTime && (
        <div
          className="pointer-events-none fixed inset-0 z-40 animate-pulse"
          style={{ boxShadow: 'inset 0 0 95px rgba(244, 63, 94, 0.45)' }}
        />
      )}

      {/* Celebratory Solve / First Blood Burst */}
      <AnimatePresence>
        {solveBurst && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16 }}
            className="pointer-events-none fixed left-1/2 top-20 z-[75] -translate-x-1/2"
          >
            <div className="clip-angular flex items-center gap-3 border border-neon-green bg-obsidian/95 px-6 py-3 shadow-[0_0_32px_rgba(0,255,136,0.5)]">
              {solveBurst.firstBlood ? (
                <Zap className="h-5 w-5 text-amber-300" />
              ) : (
                <Sparkles className="h-5 w-5 text-neon-green" />
              )}
              <span className="font-display text-sm font-black uppercase tracking-wider text-white">
                {solveBurst.firstBlood ? 'FIRST BLOOD · ' : ''}
                {solveBurst.label}
              </span>
              {solveBurst.xpEarned > 0 && (
                <span className="font-mono text-xs font-bold text-neon-cyan">
                  +{solveBurst.xpEarned} XP
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Battle HUD */}
      <InMatchHud
        me={me}
        opp={opp}
        viewerSlot={viewerSlot}
        totalProblems={totalProblems}
        curIdx={curIdx}
        remainingSec={remainingSec}
        matchState={matchState}
        soundEnabled={soundEnabled}
        onToggleSound={() =>
          updatePreferences({ soundEnabled: !soundEnabled }).catch(() => {})
        }
      />

      {(oppToast || oppDisconnectSec !== null || antiCheatWarning) && (
        <div className="clip-angular-sm flex flex-wrap items-center justify-between gap-2 border border-neon-purple/50 bg-neon-purple/15 px-4 py-2 font-mono text-xs">
          <span className="font-bold text-neon-purple">{oppToast || 'Match live'}</span>
          {antiCheatWarning && (
            <span className="text-amber-300">{antiCheatWarning}</span>
          )}
          {oppDisconnectSec !== null && (
            <span className="font-bold text-amber-300">
              Opponent disconnected — forfeits in {oppDisconnectSec}s
            </span>
          )}
        </div>
      )}

      {!prob ? (
        <AngularCard innerClassName="flex flex-1 items-center justify-center p-8 font-mono text-sm text-neon-green">
          All problems solved — finalizing match result...
        </AngularCard>
      ) : (
        <div
          ref={splitRef}
          className="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-0"
        >
          <section
            style={{ '--left-w': `${leftWidthPct}%` }}
            onCopy={(e) => {
              if (matchState.isRated) e.preventDefault();
            }}
            onContextMenu={(e) => {
              if (matchState.isRated) e.preventDefault();
            }}
            className={`clip-angular-sm flex min-h-[380px] flex-col overflow-hidden border border-white/10 bg-surface lg:w-[var(--left-w)] lg:shrink-0 ${
              matchState.isRated ? 'select-none' : ''
            }`}
          >
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-panel/75 px-3 py-2">
              {Array.from({ length: totalProblems }).map((_, idx) => {
                const solved = idx < curIdx;
                const current = idx === curIdx;
                const meta = matchState.problemMeta?.[idx];
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!current}
                    className={`clip-angular-sm flex items-center gap-1.5 px-2.5 py-1 font-mono text-xs font-semibold transition ${
                      current
                        ? 'border border-neon-green/50 bg-surface text-neon-green'
                        : solved
                          ? 'bg-neon-green/10 text-neon-green/80 opacity-85'
                          : 'cursor-not-allowed bg-panel/40 text-zinc-600'
                    }`}
                  >
                    <span>
                      {solved ? '✓' : current ? `P${idx + 1}` : `🔒 P${idx + 1}`}
                    </span>
                    {meta?.topics?.length > 0 && (
                      <ClassBadge topics={meta.topics} compact />
                    )}
                    {meta && (
                      <span className="text-[10px] opacity-80">
                        ({meta.points}pt)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <ClassBadge topics={prob.topics || []} />
                  <DifficultyIntensity difficulty={prob.difficulty} points={prob.points} />
                  {prob.compareMode === 'unordered' && (
                    <span className="rounded border border-white/10 bg-panel px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                      any order
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-zinc-500">
                  Node {curIdx + 1} / {totalProblems}
                </span>
              </div>

              <h1 className="mt-3 font-display text-2xl font-black tracking-wide text-white">
                {prob.title}
              </h1>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {prob.topics?.map((topic) => (
                  <span
                    key={topic}
                    className="rounded border border-white/10 bg-panel px-2.5 py-0.5 font-mono text-[11px] text-zinc-400"
                  >
                    {topic}
                  </span>
                ))}
              </div>

              <div className="mt-5 space-y-3">
                {renderFormattedDescription(prob.description)}
              </div>

              <div className="mt-6 space-y-3">
                <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Examples
                </h2>
                {prob.examples?.map((ex, idx) => (
                  <div
                    key={idx}
                    className="clip-angular-sm border border-white/10 bg-panel p-4 font-mono text-xs"
                  >
                    <div className="text-zinc-500">Example {idx + 1}</div>
                    <div className="mt-2 text-zinc-200">
                      <span className="text-zinc-500">Input: </span>
                      <span className="break-all">{ex.input}</span>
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

              {prob.constraints?.length > 0 && (
                <div className="mt-6">
                  <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Constraints
                  </h2>
                  <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-zinc-300">
                    {prob.constraints.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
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
            ref={rightRef}
            className="clip-angular-sm flex min-h-[500px] min-w-0 flex-1 flex-col overflow-hidden border border-white/10 bg-surface lg:min-h-0"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-panel/75 px-3.5 py-2">
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select language"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="rounded border border-white/10 bg-panel px-3 py-1.5 font-mono text-xs font-semibold text-white outline-none focus:border-neon-purple"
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
                  className="rounded border border-white/10 bg-panel px-2.5 py-1.5 font-mono text-xs text-zinc-300 outline-none focus:border-neon-purple"
                >
                  {FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}px
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <GlowButton
                  variant="ghost"
                  size="sm"
                  onClick={handleResetCode}
                  disabled={Boolean(executingMode)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </GlowButton>
                <GlowButton
                  variant="purple"
                  size="sm"
                  onClick={handleRun}
                  disabled={Boolean(executingMode)}
                >
                  <Play className="h-3.5 w-3.5" />
                  {executingMode === 'run' ? 'Running...' : 'Run'}
                </GlowButton>
                <GlowButton
                  size="sm"
                  onClick={handleSubmit}
                  disabled={Boolean(executingMode)}
                >
                  <Send className="h-3.5 w-3.5" />
                  {executingMode === 'submit' ? 'Submitting...' : 'Submit'}
                </GlowButton>
              </div>
            </div>

            <div
              className="min-h-[200px] flex-1"
              onContextMenu={(e) => {
                if (matchState.isRated) e.preventDefault();
              }}
            >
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
                  contextmenu: !matchState.isRated,
                  tabSize: language === 'javascript' ? 2 : 4,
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

                <button
                  type="button"
                  onClick={() => setConsoleOpen((o) => !o)}
                  className="rounded px-2 py-0.5 font-mono text-xs text-zinc-400 hover:bg-panel hover:text-white"
                >
                  {consoleOpen ? 'Collapse ▾' : 'Console ▴'}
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
                              className={`rounded-lg px-3 py-1 font-mono text-xs font-semibold transition ${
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
                            className="rounded-lg border border-dashed border-border px-2.5 py-1 font-mono text-xs text-zinc-400 transition hover:border-neon-purple hover:text-neon-purple"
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
                          {prob.params?.map((param) => (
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
                      Executing via Judge0...
                    </div>
                  ) : execError ? (
                    <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 font-mono text-xs text-red-300">
                      {execError}
                    </div>
                  ) : !execResult ? (
                    <p className="py-6 font-mono text-xs text-zinc-500">
                      Run or Submit your solution to see verdicts.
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
                                (execResult.customCount ?? execResult.cases?.length ?? 0) === 1
                                  ? ''
                                  : 's'
                              }`
                            : STATUS_LABELS[execResult.status] || execResult.status}
                        </span>
                        <span className="font-mono text-xs text-zinc-400">
                          {execResult.status === 'ran'
                            ? `${execResult.runtimeMs} ms`
                            : `${execResult.passedCount}/${execResult.totalCount} passed${
                                execResult.customCount > 0
                                  ? ` • ${execResult.customCount} custom`
                                  : ''
                              } • ${execResult.runtimeMs} ms`}
                        </span>
                      </div>

                      {(execResult.status === 'compile_error' ||
                        execResult.status === 'compile error') &&
                        execResult.compileError && (
                          <pre className="max-h-32 overflow-auto whitespace-pre-wrap rounded-xl border border-red-500/30 bg-obsidian p-3 font-mono text-xs text-red-300">
                            {execResult.compileError}
                          </pre>
                        )}

                      {execResult.mode === 'submit' &&
                        !execResult.passed &&
                        execResult.firstFailure?.isHidden && (
                          <div className="rounded-xl border border-red-500/30 bg-panel px-3.5 py-2.5 font-mono text-xs text-red-300">
                            Failed on a hidden test case (
                            {STATUS_LABELS[execResult.firstFailure.status] ||
                              execResult.firstFailure.status}
                            ).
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
                              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold ${
                                activeResultIdx === c.index
                                  ? 'border-white/40 bg-panel'
                                  : 'border-border bg-panel/50'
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

                      {selectedResultCase &&
                        (selectedResultCase.isHidden ? (
                          <div className="rounded-xl border border-border bg-panel p-3 font-mono text-xs text-zinc-400">
                            Hidden case —{' '}
                            {STATUS_LABELS[selectedResultCase.status] ||
                              selectedResultCase.status}{' '}
                            ({selectedResultCase.runtimeMs} ms).
                          </div>
                        ) : (
                          <div className="space-y-1.5 rounded-xl border border-border bg-panel p-3 font-mono text-xs">
                            {selectedResultCase.error && (
                              <pre className="whitespace-pre-wrap rounded bg-obsidian p-2 text-red-300">
                                {selectedResultCase.error}
                              </pre>
                            )}
                            <div>
                              <span className="text-zinc-500">Input: </span>
                              <span className="break-all text-zinc-200">
                                {JSON.stringify(selectedResultCase.input)}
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
                                {JSON.stringify(selectedResultCase.userOutput)}
                              </span>
                            </div>
                            {selectedResultCase.status !== 'ran' &&
                              selectedResultCase.hasExpected !== false && (
                                <div>
                                  <span className="text-zinc-500">Expected: </span>
                                  <span className="text-neon-green">
                                    {JSON.stringify(selectedResultCase.expected)}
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
                        ))}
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
