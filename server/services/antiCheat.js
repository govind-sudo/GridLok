const DIFFICULTY_MEDIAN_MS = {
  easy: 60000,
  medium: 150000,
  hard: 240000,
};

const KEYWORDS = new Set([
  'var', 'let', 'const', 'function', 'return', 'if', 'else', 'for', 'while',
  'do', 'break', 'continue', 'switch', 'case', 'default', 'new', 'typeof',
  'true', 'false', 'null', 'undefined', 'class', 'def', 'self', 'pass',
  'in', 'not', 'and', 'or', 'elif', 'import', 'from', 'as', 'public',
  'private', 'static', 'void', 'int', 'long', 'double', 'bool', 'boolean',
  'string', 'String', 'vector', 'auto', 'using', 'namespace', 'std', 'Map',
  'Set', 'Math', 'Array', 'len', 'range', 'min', 'max',
]);

export function tokenizeNormalized(code) {
  if (typeof code !== 'string') return [];

  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/#[^\n]*/g, ' ')
    .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ' STR ')
    .replace(/\b\d+(?:\.\d+)?\b/g, ' NUM ');

  const rawTokens = stripped.match(/[A-Za-z_]\w*|==|!=|<=|>=|&&|\|\||[+\-*/%<>=!?:;.,()[\]{}]/g) || [];
  return rawTokens.map((tok) => {
    if (/^[A-Za-z_]\w*$/.test(tok) && !KEYWORDS.has(tok) && tok !== 'STR' && tok !== 'NUM') {
      return 'ID';
    }
    return tok;
  });
}

export function computeCodeSimilarity(codeA, codeB, n = 4) {
  const tokensA = tokenizeNormalized(codeA);
  const tokensB = tokenizeNormalized(codeB);
  if (tokensA.length < 8 || tokensB.length < 8) return 0;

  const gramSize = Math.min(n, tokensA.length, tokensB.length);
  const makeGrams = (tokens) => {
    const set = new Set();
    for (let i = 0; i <= tokens.length - gramSize; i++) {
      set.add(tokens.slice(i, i + gramSize).join(' '));
    }
    return set;
  };

  const setA = makeGrams(tokensA);
  const setB = makeGrams(tokensB);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const g of setA) {
    if (setB.has(g)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 1000) / 1000;
}

export function computeSubmissionSuspicion({
  difficulty,
  solveTimeMs,
  userEvents = [],
  nowMs = Date.now(),
}) {
  let score = 0;
  const reasons = [];

  const median = DIFFICULTY_MEDIAN_MS[difficulty] || 120000;
  if (solveTimeMs > 0 && solveTimeMs < median * 0.15) {
    score += 40;
    reasons.push(`Very fast solve (${Math.round(solveTimeMs / 1000)}s vs ${Math.round(median / 1000)}s median)`);
  } else if (solveTimeMs > 0 && solveTimeMs < median * 0.3) {
    score += 20;
    reasons.push(`Fast solve (${Math.round(solveTimeMs / 1000)}s)`);
  }

  const recentLargePastes = userEvents.filter((ev) => {
    if (ev.type !== 'large_paste') return false;
    const evTime = new Date(ev.timestamp).getTime();
    return nowMs - evTime <= 45000;
  });

  if (recentLargePastes.length > 0) {
    const maxLen = Math.max(...recentLargePastes.map((e) => e.length || 0));
    score += 35;
    reasons.push(`Large paste (${maxLen} chars) before submit`);
  }

  const tabSwitches = userEvents.filter((ev) => ev.type === 'tab_switch').length;
  if (tabSwitches >= 6) {
    score += 35;
    reasons.push(`Repeated tab switching (${tabSwitches}x)`);
  } else if (tabSwitches >= 3) {
    score += 20;
    reasons.push(`Multiple tab switches (${tabSwitches}x)`);
  }

  return {
    suspicionScore: Math.min(100, score),
    suspicionReasons: reasons,
  };
}

export function evaluateMatchAntiCheat(match, problemsById) {
  if (!match.isRated) {
    return { flagged: false, flagReason: '', similarityScore: 0 };
  }

  const reasons = [];
  let maxSimilarity = 0;

  const acceptedSubs = (match.submissions || []).filter((s) => s.passed);
  const highSuspicion = acceptedSubs.find((s) => s.suspicionScore >= 60);
  if (highSuspicion) {
    reasons.push(
      `High submission suspicion (${highSuspicion.suspicionScore}/100: ${highSuspicion.suspicionReasons.join(', ')})`
    );
  }

  for (const player of match.players) {
    if (!player.user) continue;
    const uid = String(player.user);
    const evs = (match.antiCheatEvents || []).filter((e) => String(e.user) === uid);
    const tabCount = evs.filter((e) => e.type === 'tab_switch').length;
    const pasteCount = evs.filter((e) => e.type === 'large_paste').length;

    if (tabCount >= 5) {
      reasons.push(`${player.username}: excessive tab switching (${tabCount}x)`);
    }
    if (pasteCount >= 2) {
      reasons.push(`${player.username}: multiple large pastes (${pasteCount}x)`);
    }
  }

  const byProblem = new Map();
  for (const sub of acceptedSubs) {
    const pid = String(sub.problem);
    if (!byProblem.has(pid)) byProblem.set(pid, {});
    byProblem.get(pid)[sub.slot] = sub;
  }

  for (const [pid, pair] of byProblem.entries()) {
    if (pair[0] && pair[1]) {
      const sim = computeCodeSimilarity(pair[0].code, pair[1].code);
      if (sim > maxSimilarity) maxSimilarity = sim;
      if (sim >= 0.8) {
        const title = problemsById.get(pid)?.title || pid;
        reasons.push(
          `High solution similarity (${Math.round(sim * 100)}%) on ${title}`
        );
      }
    }
  }

  return {
    flagged: reasons.length > 0,
    flagReason: reasons.join('; '),
    similarityScore: maxSimilarity,
  };
}
