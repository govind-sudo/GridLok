import { PROBLEM_CLASSES, getClassForTopics } from '@config/progression.js';
import {
  Binary,
  BrainCircuit,
  Compass,
  Crown,
  Crosshair,
  Flame,
  Shield,
  Skull,
  Swords,
} from 'lucide-react';

const ICON_MAP = {
  Swords,
  Compass,
  BrainCircuit,
  Crown,
  Shield,
  Crosshair,
  Binary,
};

export function getClassMeta(classId, topics = []) {
  if (classId) {
    const found = PROBLEM_CLASSES.find((c) => c.id === classId);
    if (found) return found;
  }
  return getClassForTopics(topics);
}

export function ClassBadge({ classId = null, topics = [], compact = false, className = '' }) {
  const cls = getClassMeta(classId, topics);
  const Icon = ICON_MAP[cls.icon] || Swords;

  return (
    <span
      className={`clip-angular-sm inline-flex items-center gap-1.5 border px-2.5 py-1 font-hud text-[11px] font-bold uppercase tracking-wider ${className}`}
      style={{
        color: cls.color,
        borderColor: `${cls.color}55`,
        backgroundColor: cls.bgTint,
      }}
      title={cls.subtitle}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {!compact && <span>{cls.name}</span>}
    </span>
  );
}

export function DifficultyIntensity({ difficulty = 'easy', points = 1, showPoints = true }) {
  const d = String(difficulty).toLowerCase();
  const count = d === 'hard' ? 3 : d === 'medium' ? 2 : 1;
  const color =
    d === 'hard' ? '#fb7185' : d === 'medium' ? '#fbbf24' : '#00ff88';

  return (
    <span
      className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase"
      style={{ color }}
    >
      <span className="inline-flex items-center gap-0.5">
        {Array.from({ length: count }).map((_, i) =>
          d === 'hard' ? (
            <Skull key={i} className="h-3.5 w-3.5" />
          ) : (
            <Flame key={i} className="h-3.5 w-3.5" />
          )
        )}
      </span>
      <span>{d}</span>
      {showPoints && (
        <>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-200">{points}pt</span>
        </>
      )}
    </span>
  );
}
