/**
 * Shared Daily Challenge Rules & Schedule Configuration (Client + Server).
 */

// 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
export const DAILY_DIFFICULTY_SCHEDULE = {
  1: 'easy',   // Mon
  2: 'easy',   // Tue
  3: 'medium', // Wed
  4: 'medium', // Thu
  5: 'hard',   // Fri
  6: 'medium', // Sat
  0: 'medium', // Sun
};

export const DAILY_NO_REPEAT_DAYS = 60;
export const DAILY_QUEUE_LOOKAHEAD_DAYS = 60;
export const DAILY_LOW_QUEUE_WARNING_THRESHOLD = 7;
export const DAILY_WRONG_PENALTY_MS = 30 * 1000;

export const DAILY_WEEKLY_POINTS = {
  first: 100,
  second: 70,
  third: 50,
  top10: 30,
  solve: 10,
};

export const DAILY_BASE_XP = {
  easy: 60,
  medium: 90,
  hard: 140,
};

export const DAILY_STREAK_MILESTONE_XP = {
  3: 50,
  7: 150,
  14: 300,
  30: 600,
  60: 1200,
  100: 2500,
};

export const DAILY_TOP10_BONUS_XP = 50;
export const DAILY_FREEZE_INTERVAL_DAYS = 7;
export const DAILY_MAX_FREEZES = 2;

export const DAILY_STREAK_UNLOCKS = {
  avatarId: 'streak-01',
  avatarRequiredStreak: 7,
  frameId: 'solar-flare',
  frameRequiredStreak: 14,
};

export function getWeeklyPointsForRank(rank) {
  if (!rank || rank < 1) return DAILY_WEEKLY_POINTS.solve;
  if (rank === 1) return DAILY_WEEKLY_POINTS.first;
  if (rank === 2) return DAILY_WEEKLY_POINTS.second;
  if (rank === 3) return DAILY_WEEKLY_POINTS.third;
  if (rank <= 10) return DAILY_WEEKLY_POINTS.top10;
  return DAILY_WEEKLY_POINTS.solve;
}
