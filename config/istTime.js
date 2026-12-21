/**
 * Shared Asia/Kolkata (IST) Date Key & Time Helpers (Client + Server).
 * Never uses local timezone or local midnight methods; always applies fixed UTC+05:30.
 */

export const IST_TIMEZONE = 'Asia/Kolkata';
export const IST_OFFSET_MS = 330 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toTimestampMs(date = new Date()) {
  if (typeof date === 'number') return date;
  if (date instanceof Date) return date.getTime();
  const parsed = Date.parse(String(date));
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Returns "YYYY-MM-DD" in IST for the given instant.
 */
export function getISTDateKey(date = new Date()) {
  const istShifted = new Date(toTimestampMs(date) + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = pad2(istShifted.getUTCMonth() + 1);
  const day = pad2(istShifted.getUTCDate());
  return `${year}-${month}-${day}`;
}

/**
 * Validates YYYY-MM-DD format cleanly.
 */
export function isValidDateKey(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    return false;
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() + 1 === m &&
    check.getUTCDate() === d
  );
}

/**
 * Parses a "YYYY-MM-DD" dateKey to exact IST 00:00:00.000 and 23:59:59.999 UTC instants.
 */
export function getISTDayBounds(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const istMidnightAsUtc = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  const startMs = istMidnightAsUtc - IST_OFFSET_MS;
  const endMs = startMs + DAY_MS - 1;
  return {
    startMs,
    endMs,
    startDate: new Date(startMs),
    endDate: new Date(endMs),
  };
}

/**
 * Shifts a "YYYY-MM-DD" dateKey by deltaDays calendar days in IST.
 */
export function addDaysToDateKey(dateKey, deltaDays = 0) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

/**
 * Returns IST hour (0..23) for the given instant.
 */
export function getISTHour(date = new Date()) {
  const istShifted = new Date(toTimestampMs(date) + IST_OFFSET_MS);
  return istShifted.getUTCHours();
}

/**
 * Returns IST day of week (0 = Sunday .. 6 = Saturday) for a "YYYY-MM-DD" dateKey.
 */
export function getISTWeekday(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Whole days difference between dateKeyA and dateKeyB (dateKeyB - dateKeyA).
 */
export function diffDateKeysDays(dateKeyA, dateKeyB) {
  const [y1, m1, d1] = dateKeyA.split('-').map(Number);
  const [y2, m2, d2] = dateKeyB.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / DAY_MS);
}

/**
 * Returns seconds remaining until 00:00:00 IST next day.
 */
export function getSecondsUntilISTMidnight(date = new Date()) {
  const nowMs = toTimestampMs(date);
  const todayKey = getISTDateKey(nowMs);
  const { endMs } = getISTDayBounds(todayKey);
  const nextMidnightMs = endMs + 1;
  return Math.max(0, Math.ceil((nextMidnightMs - nowMs) / 1000));
}

/**
 * Formats seconds into HH:MM:SS.
 */
export function formatCountdownHMS(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = pad2(Math.floor(s / 3600));
  const mins = pad2(Math.floor((s % 3600) / 60));
  const secs = pad2(s % 60);
  return `${hrs}:${mins}:${secs}`;
}

/**
 * Formats duration in milliseconds as mm:ss.t or m:ss.
 */
export function formatSolveDuration(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '--';
  const totalSec = Math.max(0, Math.floor(Number(ms) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${pad2(mins)}m ${pad2(secs)}s`;
  return `${pad2(mins)}:${pad2(secs)}`;
}

/**
 * Returns Monday..Sunday dateKeys covering the current IST week containing dateKey.
 */
export function getISTWeekDateKeys(dateKey) {
  const weekday = getISTWeekday(dateKey); // 0 Sun .. 6 Sat
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const mondayKey = addDaysToDateKey(dateKey, mondayOffset);
  const keys = [];
  for (let i = 0; i < 7; i += 1) {
    keys.push(addDaysToDateKey(mondayKey, i));
  }
  return keys;
}
