/**
 * Shared Progression Config: Problem Classes, Badges, XP/Level, Seasons & Daily Missions.
 */

export const PROBLEM_CLASSES = [
  {
    id: 'striker',
    name: 'Striker',
    subtitle: 'Arrays & Strings',
    topics: ['arrays', 'strings', 'two-pointers', 'sliding-window', 'hash-maps'],
    color: '#00ff88',
    glow: 'rgba(0, 255, 136, 0.35)',
    bgTint: 'rgba(0, 255, 136, 0.12)',
    icon: 'Swords',
  },
  {
    id: 'scout',
    name: 'Scout',
    subtitle: 'Graphs & Trees',
    topics: ['graphs', 'trees'],
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.35)',
    bgTint: 'rgba(56, 189, 248, 0.12)',
    icon: 'Compass',
  },
  {
    id: 'mastermind',
    name: 'Mastermind',
    subtitle: 'Dynamic Programming',
    topics: ['dp'],
    color: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.38)',
    bgTint: 'rgba(168, 85, 247, 0.12)',
    icon: 'BrainCircuit',
  },
  {
    id: 'tactician',
    name: 'Tactician',
    subtitle: 'Greedy & Math',
    topics: ['greedy', 'math', 'recursion'],
    color: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.35)',
    bgTint: 'rgba(251, 191, 36, 0.12)',
    icon: 'Crown',
  },
  {
    id: 'defender',
    name: 'Defender',
    subtitle: 'Stack, Queue & Heap',
    topics: ['stacks', 'queues', 'heaps', 'linked-list'],
    color: '#fb923c',
    glow: 'rgba(251, 146, 60, 0.35)',
    bgTint: 'rgba(251, 146, 60, 0.12)',
    icon: 'Shield',
  },
  {
    id: 'sniper',
    name: 'Sniper',
    subtitle: 'Binary Search & Sorting',
    topics: ['binary-search', 'sorting'],
    color: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.35)',
    bgTint: 'rgba(244, 63, 94, 0.12)',
    icon: 'Crosshair',
  },
  {
    id: 'hacker',
    name: 'Hacker',
    subtitle: 'Bit Manipulation',
    topics: ['bit-manipulation'],
    color: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.38)',
    bgTint: 'rgba(34, 211, 238, 0.12)',
    icon: 'Binary',
  },
];

export function getClassForTopics(topics = []) {
  const list = Array.isArray(topics) ? topics : [];
  // Prioritize specific classes over broad arrays/strings when multi-tagged
  const priorityOrder = ['hacker', 'sniper', 'mastermind', 'scout', 'defender', 'tactician', 'striker'];
  for (const cid of priorityOrder) {
    const cls = PROBLEM_CLASSES.find((c) => c.id === cid);
    if (cls && list.some((t) => cls.topics.includes(t))) {
      return cls;
    }
  }
  return PROBLEM_CLASSES[0];
}

export function getClassesForTopics(topics = []) {
  const list = Array.isArray(topics) ? topics : [];
  const matched = PROBLEM_CLASSES.filter((c) => list.some((t) => c.topics.includes(t)));
  return matched.length ? matched : [PROBLEM_CLASSES[0]];
}

const CLASS_THRESHOLDS = [0, 1, 3, 6, 10, 16, 24, 35, 50, 75, 100];

export function getClassLevel(solvedCount = 0) {
  let lv = 1;
  for (let i = 1; i < CLASS_THRESHOLDS.length; i += 1) {
    if (solvedCount >= CLASS_THRESHOLDS[i]) {
      lv = Math.min(10, i);
    }
  }
  const curThreshold = CLASS_THRESHOLDS[lv] ?? 0;
  const nextThreshold = lv < 10 ? CLASS_THRESHOLDS[lv + 1] : 100;
  return {
    level: lv,
    solvedCount,
    nextThreshold,
    progressPct:
      lv >= 10
        ? 100
        : Math.min(
            100,
            Math.max(0, Math.round(((solvedCount - curThreshold) / Math.max(1, nextThreshold - curThreshold)) * 100))
          ),
  };
}

export function getLevelInfo(totalXp = 0) {
  let xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  let need = 150;
  while (xp >= need && level < 100) {
    xp -= need;
    level += 1;
    need = 150 + (level - 1) * 60;
  }
  return {
    level,
    currentXp: xp,
    nextXp: need,
    totalXp: Math.max(0, Math.floor(Number(totalXp) || 0)),
    progressPct: Math.min(100, Math.round((xp / Math.max(1, need)) * 100)),
  };
}

export const CURRENT_SEASON = {
  id: 'S1',
  name: 'Season 01: Neon Genesis',
  splitLabel: 'Split 1 // Ranked Circuit',
  endsAt: '2027-02-01T00:00:00Z',
};

export function getSeasonDaysLeft(nowMs = Date.now()) {
  const diff = new Date(CURRENT_SEASON.endsAt).getTime() - nowMs;
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export const BADGE_CATALOG = [
  { id: 'first-blood', name: 'First Blood', desc: 'Score the opening solve in a match', rarity: 'rare', icon: 'Zap', target: 1, category: 'match' },
  { id: 'flawless', name: 'Flawless Protocol', desc: 'Win a match with zero wrong submissions', rarity: 'epic', icon: 'ShieldCheck', target: 1, category: 'match' },
  { id: 'comeback', name: 'Clutch Reversal', desc: 'Win after trailing by 2+ points', rarity: 'legendary', icon: 'Flame', target: 1, category: 'match' },
  { id: 'speedrunner', name: 'Speedrunner', desc: 'Solve a Hard problem in under 5 minutes', rarity: 'epic', icon: 'Timer', target: 1, category: 'skill' },
  { id: 'streak-3', name: 'Hot Streak III', desc: 'Win 3 ranked matches in a row', rarity: 'common', icon: 'TrendingUp', target: 3, category: 'streak' },
  { id: 'streak-5', name: 'Unstoppable V', desc: 'Win 5 ranked matches in a row', rarity: 'rare', icon: 'Flame', target: 5, category: 'streak' },
  { id: 'streak-10', name: 'Apex Surge X', desc: 'Win 10 ranked matches in a row', rarity: 'legendary', icon: 'Crown', target: 10, category: 'streak' },
  { id: 'daily-grinder', name: 'Daily Grinder', desc: 'Claim 5 daily missions or hold a 5-day login streak', rarity: 'rare', icon: 'CalendarCheck', target: 5, category: 'grind' },
  { id: 'daily-starter', name: 'Daily Starter', desc: 'Solve your first Daily Challenge', rarity: 'common', icon: 'Sparkles', target: 1, category: 'daily' },
  { id: 'week-warrior', name: 'Week Warrior', desc: 'Reach a 7-day Daily Challenge streak', rarity: 'rare', icon: 'Flame', target: 7, category: 'daily' },
  { id: 'fortnight', name: 'Fortnight', desc: 'Reach a 14-day Daily Challenge streak', rarity: 'epic', icon: 'Shield', target: 14, category: 'daily' },
  { id: 'monthly-legend', name: 'Monthly Legend', desc: 'Reach a 30-day Daily Challenge streak', rarity: 'legendary', icon: 'Crown', target: 30, category: 'daily' },
  { id: 'centurion', name: 'Centurion', desc: 'Reach a 100-day Daily Challenge streak', rarity: 'legendary', icon: 'Trophy', target: 100, category: 'daily' },
  { id: 'speed-demon', name: 'Speed Demon', desc: 'Finish Top 3 on a Daily Challenge leaderboard', rarity: 'epic', icon: 'Zap', target: 1, category: 'daily' },
  { id: 'perfect-day', name: 'Perfect Day', desc: 'Solve a Daily Challenge with zero wrong submissions', rarity: 'rare', icon: 'Target', target: 1, category: 'daily' },
  ...PROBLEM_CLASSES.flatMap((cls) => [
    {
      id: `${cls.id}-10`,
      name: `${cls.name} Initiate`,
      desc: `Solve 10 ${cls.subtitle} problems`,
      rarity: 'common',
      icon: cls.icon,
      color: cls.color,
      classId: cls.id,
      target: 10,
      category: 'class',
    },
    {
      id: `${cls.id}-50`,
      name: `${cls.name} Veteran`,
      desc: `Solve 50 ${cls.subtitle} problems`,
      rarity: 'epic',
      icon: cls.icon,
      color: cls.color,
      classId: cls.id,
      target: 50,
      category: 'class',
    },
    {
      id: `${cls.id}-100`,
      name: `${cls.name} Mythic`,
      desc: `Solve 100 ${cls.subtitle} problems`,
      rarity: 'legendary',
      icon: cls.icon,
      color: cls.color,
      classId: cls.id,
      target: 100,
      category: 'class',
    },
  ]),
];

export const DAILY_MISSION_POOL = [
  { id: 'win-rapid-1', title: 'Win 1 Rapid Match', type: 'win_rapid', target: 1, xpReward: 120 },
  { id: 'win-any-1', title: 'Win Any Arena Match', type: 'win_match', target: 1, xpReward: 100 },
  { id: 'play-matches-2', title: 'Complete 2 Matches', type: 'play_match', target: 2, xpReward: 90 },
  { id: 'solve-medium-2', title: 'Solve 2 Medium Problems', type: 'solve_medium', target: 2, xpReward: 110 },
  { id: 'solve-any-3', title: 'Solve 3 Problems (Any Mode)', type: 'solve_any', target: 3, xpReward: 85 },
  { id: 'first-blood-1', title: 'Claim First Blood in a Match', type: 'first_blood', target: 1, xpReward: 130 },
];
