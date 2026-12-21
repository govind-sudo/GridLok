import { formatSolveDuration, getISTDateKey, getISTWeekday } from '@config/istTime.js';
import { Calendar, Check, ChevronLeft, ChevronRight, Flame, Snowflake } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';
import AngularCard from './AngularCard';
import SectionHeader from './SectionHeader';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function DailyStreakCalendar() {
  const todayKey = getISTDateKey();
  const [todayY, todayM] = todayKey.split('-').map(Number);

  const [viewYear, setViewYear] = useState(todayY);
  const [viewMonth, setViewMonth] = useState(todayM); // 1..12
  const [calendarData, setCalendarData] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);

  useEffect(() => {
    api
      .get('/daily/calendar')
      .then((res) => setCalendarData(res.data))
      .catch(() => {});
  }, []);

  const attemptByDate = useMemo(() => {
    const map = new Map();
    for (const a of calendarData?.attempts || []) {
      map.set(a.dateKey, a);
    }
    return map;
  }, [calendarData]);

  const frozenSet = useMemo(
    () => new Set(calendarData?.dailyStreak?.frozenDateKeys || []),
    [calendarData]
  );

  const daysInMonth = useMemo(() => {
    return new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  }, [viewMonth, viewYear]);

  const leadingBlanks = useMemo(() => {
    const firstKey = `${viewYear}-${String(viewMonth).padStart(2, '0')}-01`;
    const wd = getISTWeekday(firstKey); // 0 Sun .. 6 Sat
    return wd === 0 ? 6 : wd - 1;
  }, [viewMonth, viewYear]);

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewYear > todayY || (viewYear === todayY && viewMonth >= todayM)) return;
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const streak = calendarData?.dailyStreak || {
    current: 0,
    best: 0,
    freezes: 0,
  };

  return (
    <AngularCard innerClassName="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <SectionHeader
          kicker="IST Daily Circuit"
          title="Daily Streak Calendar"
          accentColor="#00ff88"
        />

        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
          <div className="clip-angular-sm flex items-center gap-1.5 border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            <span>
              Current: <strong className="text-white">{streak.current || 0}d</strong>
            </span>
          </div>
          <div className="clip-angular-sm flex items-center gap-1.5 border border-neon-purple/40 bg-neon-purple/10 px-3 py-1.5 text-purple-200">
            <Calendar className="h-3.5 w-3.5 text-neon-purple" />
            <span>
              Best: <strong className="text-white">{streak.best || 0}d</strong>
            </span>
          </div>
          <div className="clip-angular-sm flex items-center gap-1.5 border border-sky-400/40 bg-sky-400/10 px-3 py-1.5 text-sky-300">
            <Snowflake className="h-3.5 w-3.5" />
            <span>
              Freezes: <strong className="text-white">{streak.freezes || 0}/2</strong>
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h3 className="font-hud text-sm font-bold uppercase tracking-wider text-zinc-200">
          {MONTH_NAMES[viewMonth - 1]} {viewYear} (IST)
        </h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="clip-angular-sm border border-white/10 bg-panel p-1.5 text-zinc-400 hover:border-white/30 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={nextMonth}
            disabled={viewYear === todayY && viewMonth >= todayM}
            aria-label="Next month"
            className="clip-angular-sm border border-white/10 bg-panel p-1.5 text-zinc-400 hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1.5 text-center font-mono text-[10px] uppercase text-zinc-500">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <div key={`blank-${i}`} className="h-10 rounded bg-transparent" />
        ))}

        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const dateKey = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
          const attempt = attemptByDate.get(dateKey);
          const isSolved = attempt?.status === 'solved';
          const isFrozen = !isSolved && frozenSet.has(dateKey);
          const isToday = dateKey === todayKey;
          const isFuture = dateKey > todayKey;

          let tileClass = 'border-white/10 bg-panel/60 text-zinc-500';
          if (isSolved) {
            tileClass =
              'border-neon-green/60 bg-neon-green/20 text-neon-green shadow-[0_0_12px_rgba(0,255,136,0.2)]';
          } else if (isFrozen) {
            tileClass =
              'border-sky-400/60 bg-sky-500/20 text-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.2)]';
          } else if (isToday) {
            tileClass = 'border-amber-400/60 bg-amber-400/10 text-amber-300';
          } else if (!isFuture && attempt) {
            tileClass = 'border-rose-500/30 bg-rose-500/10 text-rose-300';
          }

          return (
            <button
              key={dateKey}
              type="button"
              onClick={() => setSelectedDay({ dateKey, attempt, isFrozen, isSolved, isFuture })}
              className={`clip-angular-sm relative flex h-10 flex-col items-center justify-center border font-mono text-xs font-bold transition hover:brightness-125 ${tileClass} ${
                isToday ? 'ring-1 ring-amber-400/60' : ''
              }`}
              title={`${dateKey}: ${isSolved ? 'Solved' : isFrozen ? 'Freeze Saved' : isToday ? 'Today' : isFuture ? 'Upcoming' : 'Missed'}`}
            >
              <span>{dayNum}</span>
              {isSolved && <Check className="h-2.5 w-2.5" />}
              {isFrozen && <Snowflake className="h-2.5 w-2.5" />}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono text-[11px] text-zinc-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-neon-green/70" /> Solved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-400/80" /> Freeze Saved
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400/70" /> Today (IST)
          </span>
        </div>

        {selectedDay && !selectedDay.isFuture && (
          <div className="flex items-center gap-3 text-zinc-200">
            <span>
              <strong>{selectedDay.dateKey}</strong>:{' '}
              {selectedDay.isSolved
                ? `Solved in ${formatSolveDuration(selectedDay.attempt.solveTimeMs)} (${selectedDay.attempt.wrongSubmissions || 0} wrong)`
                : selectedDay.isFrozen
                  ? 'Protected by Streak Freeze'
                  : selectedDay.dateKey === todayKey
                    ? 'Pending today'
                    : 'Missed'}
            </span>
            {selectedDay.dateKey < todayKey && (
              <Link
                to={`/daily/${selectedDay.dateKey}`}
                className="text-neon-green underline hover:text-emerald-300"
              >
                Practice →
              </Link>
            )}
          </div>
        )}
      </div>
    </AngularCard>
  );
}
