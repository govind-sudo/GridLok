import Match from '../models/Match.js';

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

export async function recordBotSolve({ matchId, problem }) {
  const match = await Match.findById(matchId);
  if (!match || match.status !== 'active' || !match.startedAt || !match.endsAt) {
    return null;
  }
  if (Date.now() > match.endsAt.getTime()) {
    return null;
  }

  const botPlayer = match.players[1];
  if (!botPlayer || !botPlayer.isBot) return null;

  const alreadySolved = botPlayer.solvedProblems.some(
    (s) => s.problem.toString() === problem._id.toString()
  );
  if (alreadySolved) return null;

  const solvedAtMs = Math.max(0, Date.now() - match.startedAt.getTime());
  botPlayer.solvedProblems.push({ problem: problem._id, solvedAtMs });
  botPlayer.score += problem.points;
  if (match.firstBloodSlot === null || match.firstBloodSlot === undefined) {
    match.firstBloodSlot = 1;
  }
  const humanPlayer = match.players[0];
  if (humanPlayer) {
    const deficit = botPlayer.score - (humanPlayer.score || 0);
    if (deficit > (humanPlayer.maxDeficit || 0)) {
      humanPlayer.maxDeficit = deficit;
    }
  }
  await match.save();

  return {
    match,
    botSolvedAll: botPlayer.solvedProblems.length >= match.problems.length,
  };
}
