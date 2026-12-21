import { PROBLEM_CLASSES, getClassLevel } from '@config/progression.js';

export default function ClassRadarChart({ classStats = {} }) {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const count = PROBLEM_CLASSES.length;

  const pointsData = PROBLEM_CLASSES.map((cls, i) => {
    const angle = (-Math.PI / 2) + (i * 2 * Math.PI) / count;
    const solved = classStats?.[cls.id] ?? 0;
    const lvInfo = getClassLevel(solved);
    const ratio = Math.max(0.14, lvInfo.level / 10);
    return {
      cls,
      angle,
      lvInfo,
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
      lx: cx + Math.cos(angle) * (maxR + 24),
      ly: cy + Math.sin(angle) * (maxR + 20),
    };
  });

  const polygonPoints = pointsData.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr] md:items-center">
      <div className="mx-auto w-[260px]">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-[250px] w-[260px] overflow-visible">
          {[0.25, 0.5, 0.75, 1].map((ring) => {
            const ringPts = pointsData
              .map(
                (p) =>
                  `${(cx + Math.cos(p.angle) * maxR * ring).toFixed(1)},${(
                    cy +
                    Math.sin(p.angle) * maxR * ring
                  ).toFixed(1)}`
              )
              .join(' ');
            return (
              <polygon
                key={ring}
                points={ringPts}
                fill="none"
                stroke="rgba(255,255,255,0.09)"
                strokeWidth="1"
              />
            );
          })}

          {pointsData.map((p) => (
            <line
              key={p.cls.id}
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(p.angle) * maxR}
              y2={cy + Math.sin(p.angle) * maxR}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="1"
            />
          ))}

          <polygon
            points={polygonPoints}
            fill="rgba(0, 255, 136, 0.16)"
            stroke="#00ff88"
            strokeWidth="2"
          />

          {pointsData.map((p) => (
            <g key={p.cls.id}>
              <circle cx={p.x} cy={p.y} r="3.5" fill={p.cls.color} stroke="#07070b" strokeWidth="1" />
              <text
                x={p.lx}
                y={p.ly}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={p.cls.color}
                className="font-hud text-[9px] font-bold uppercase"
              >
                {p.cls.name}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <div className="space-y-2.5">
        {pointsData.map(({ cls, lvInfo }) => (
          <div key={cls.id}>
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: cls.color }} />
                <span className="font-hud font-bold uppercase text-white">{cls.name}</span>
                <span className="font-mono text-[10px] text-zinc-500">{cls.subtitle}</span>
              </div>
              <div className="font-mono text-[11px]">
                <span style={{ color: cls.color }} className="font-bold">
                  Lv.{lvInfo.level}
                </span>
                <span className="text-zinc-500"> · {lvInfo.solvedCount} solved</span>
              </div>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${lvInfo.progressPct}%`,
                  backgroundColor: cls.color,
                  boxShadow: `0 0 8px ${cls.glow}`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
