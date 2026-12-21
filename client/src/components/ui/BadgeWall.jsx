import { BADGE_CATALOG } from '@config/progression.js';
import {
  Award,
  Binary,
  BrainCircuit,
  CalendarCheck,
  Compass,
  Crown,
  Crosshair,
  Flame,
  Lock,
  Shield,
  ShieldCheck,
  Swords,
  Timer,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useState } from 'react';

const BADGE_ICONS = {
  Zap,
  ShieldCheck,
  Flame,
  Timer,
  TrendingUp,
  Crown,
  CalendarCheck,
  Swords,
  Compass,
  BrainCircuit,
  Shield,
  Crosshair,
  Binary,
};

const RARITY_STYLES = {
  common: { border: 'rgba(148, 163, 184, 0.45)', color: '#cbd5e1', label: 'COMMON' },
  rare: { border: 'rgba(56, 189, 248, 0.55)', color: '#38bdf8', label: 'RARE' },
  epic: { border: 'rgba(168, 85, 247, 0.6)', color: '#c084fc', label: 'EPIC' },
  legendary: { border: 'rgba(251, 191, 36, 0.7)', color: '#fde047', label: 'LEGENDARY' },
};

function computeBadgeProgress(badge, user) {
  if (!user) return 0;
  if (badge.classId) {
    return user.classStats?.[badge.classId] ?? 0;
  }
  if (badge.id.startsWith('streak-')) {
    return user.winStreak ?? 0;
  }
  if (badge.id === 'daily-grinder') {
    return Math.max(user.missionsClaimedTotal ?? 0, user.loginStreak?.count ?? 0);
  }
  return 0;
}

export default function BadgeWall({ badges = [], user = null }) {
  const [filter, setFilter] = useState('all');
  const unlockedMap = new Map((badges || []).map((b) => [b.id, b.unlockedAt]));

  const filtered = BADGE_CATALOG.filter((b) => {
    if (filter === 'unlocked') return unlockedMap.has(b.id);
    if (filter === 'locked') return !unlockedMap.has(b.id);
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-zinc-400">
          Unlocked:{' '}
          <span className="font-bold text-neon-green">{unlockedMap.size}</span> / {BADGE_CATALOG.length}
        </p>
        <div className="flex gap-1.5">
          {['all', 'unlocked', 'locked'].map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`clip-angular-sm px-3 py-1 font-hud text-[11px] font-bold uppercase transition ${
                filter === tab
                  ? 'bg-neon-green text-obsidian'
                  : 'border border-white/10 bg-panel text-zinc-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((badge) => {
          const isUnlocked = unlockedMap.has(badge.id);
          const Icon = BADGE_ICONS[badge.icon] || Award;
          const rarity = RARITY_STYLES[badge.rarity] || RARITY_STYLES.common;
          const accent = badge.color || rarity.color;
          const progress = isUnlocked ? badge.target : Math.min(badge.target, computeBadgeProgress(badge, user));
          const pct = Math.min(100, Math.round((progress / Math.max(1, badge.target)) * 100));

          return (
            <div
              key={badge.id}
              className={`clip-angular-sm border p-3.5 transition ${
                isUnlocked ? 'bg-panel/90' : 'border-white/10 bg-panel/40 opacity-70'
              }`}
              style={{
                borderColor: isUnlocked ? accent : 'rgba(255,255,255,0.08)',
                boxShadow: isUnlocked ? `0 0 18px -8px ${accent}` : 'none',
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="clip-angular-sm flex h-10 w-10 shrink-0 items-center justify-center border"
                  style={{
                    borderColor: isUnlocked ? accent : 'rgba(255,255,255,0.12)',
                    backgroundColor: isUnlocked ? `${accent}20` : 'rgba(255,255,255,0.03)',
                    color: isUnlocked ? accent : '#71717a',
                  }}
                >
                  {isUnlocked ? <Icon className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="truncate font-hud text-xs font-bold uppercase text-white">
                      {badge.name}
                    </h4>
                    <span
                      className="font-mono text-[9px] font-bold uppercase"
                      style={{ color: isUnlocked ? accent : '#71717a' }}
                    >
                      {rarity.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-400">{badge.desc}</p>
                  {badge.target > 1 && (
                    <div className="mt-2">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: accent }}
                        />
                      </div>
                      <p className="mt-0.5 font-mono text-[9px] text-zinc-500">
                        {progress} / {badge.target}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
