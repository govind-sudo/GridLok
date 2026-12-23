import { mutateLiveMatchState } from './matchStateStore.js';

const BOT_DELAY_RANGES_MS = {
  easy: [18000, 35000],
  medium: [35000, 65000],
  hard: [65000, 100000],
};

function randomDelay(difficulty) {
  const [min, max] = BOT_DELAY_RANGES_MS[difficulty] || [25000, 45000];
  return Math.floor(min + Math.random() * (max - min));
}

export function scheduleBotProgress({
  matchId,
  problems,
  botTimersMap,
  onBotSolveProblem,
}) {
  const timers = new Set();
  botTimersMap.set(matchId, timers);

  let cumulativeDelay = 0;

  problems.forEach((problem, index) => {
    cumulativeDelay += randomDelay(problem.difficulty);

    const timer = setTimeout(async () => {
      timers.delete(timer);
      try {
        await onBotSolveProblem({ matchId, problem, problemIndex: index });
      } catch (err) {
        console.error('Bot solve step error:', err);
      }
    }, cumulativeDelay);

    timers.add(timer);
  });
}

export function clearBotTimers(matchId, botTimersMap) {
  const timers = botTimersMap.get(matchId);
  if (!timers) return;
  for (const t of timers) {
    clearTimeout(t);
  }
  botTimersMap.delete(matchId);
}

/**
 * Updates bot solve progress exclusively in Redis/in-memory live match store
 * (0 Mongo reads/writes during live match; flushed once on match end).
 */
export async function recordBotSolve({ matchId, problem }) {
  let botSolvedAll = false;
  const res = await mutateLiveMatchState(matchId, (state) => {
    if (state.status !== 'active' || !state.startedAtMs || !state.endsAtMs) {
      return false;
    }
    if (Date.now() > state.endsAtMs) return false;

    const botPlayer = state.players[1];
    if (!botPlayer || !botPlayer.isBot) return false;

    const alreadySolved = botPlayer.solvedProblems.some(
      (s) => String(s.problem) === String(problem._id)
    );
    if (alreadySolved) return false;

    const solvedAtMs = Math.max(0, Date.now() - state.startedAtMs);
    botPlayer.solvedProblems.push({ problem: String(problem._id), solvedAtMs });
    botPlayer.score += problem.points;
    if (state.firstBloodSlot === null || state.firstBloodSlot === undefined) {
      state.firstBloodSlot = 1;
    }
    const humanPlayer = state.players[0];
    if (humanPlayer) {
      const deficit = botPlayer.score - (humanPlayer.score || 0);
      if (deficit > (humanPlayer.maxDeficit || 0)) {
        humanPlayer.maxDeficit = deficit;
      }
    }
    botSolvedAll = botPlayer.solvedProblems.length >= state.problems.length;
    return true;
  });

  if (!res || !res.outcome) return null;
  return {
    match: res.state,
    botSolvedAll,
  };
}
