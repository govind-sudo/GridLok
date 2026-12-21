import { getLevelInfo } from '@config/progression.js';

export default function XPBar({ totalXp = 0, compact = false, className = '' }) {
  const info = getLevelInfo(totalXp);

  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-display font-bold tracking-wider text-neon-cyan">
          <span className="clip-angular-sm bg-cyan-400/15 px-2 py-0.5 text-[11px] text-cyan-300 ring-1 ring-cyan-400/40">
            LV.{info.level}
          </span>
          {!compact && <span className="font-hud text-[11px] uppercase text-zinc-400">Operative XP</span>}
        </span>
        <span className="font-mono text-[11px] text-zinc-400">
          <span className="text-zinc-200">{info.currentXp}</span> / {info.nextXp} XP
        </span>
      </div>
      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-white/10">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 via-neon-green to-emerald-300 transition-all duration-500"
          style={{
            width: `${info.progressPct}%`,
            boxShadow: '0 0 12px rgba(34, 211, 238, 0.5)',
          }}
        />
      </div>
    </div>
  );
}
