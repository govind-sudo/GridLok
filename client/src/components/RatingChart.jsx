const SERIES = [
  { key: 'blitz', label: 'Blitz', color: '#00ff88' },
  { key: 'rapid', label: 'Rapid', color: '#a855f7' },
  { key: 'classic', label: 'Classic', color: '#38bdf8' },
];

export default function RatingChart({ ratingHistory }) {
  const width = 680;
  const height = 220;
  const padX = 44;
  const padY = 24;

  const allValues = SERIES.flatMap((s) =>
    (ratingHistory?.[s.key] || []).map((pt) => pt.rating)
  );
  const minRating = Math.min(1100, ...(allValues.length ? allValues : [1200])) - 30;
  const maxRating = Math.max(1300, ...(allValues.length ? allValues : [1200])) + 30;
  const span = Math.max(100, maxRating - minRating);

  const yFor = (val) =>
    height - padY - ((val - minRating) / span) * (height - padY * 2);

  const buildPath = (points) => {
    if (!points || points.length === 0) return '';
    if (points.length === 1) {
      const y = yFor(points[0].rating);
      return `M ${padX} ${y} L ${width - padX} ${y}`;
    }
    return points
      .map((pt, idx) => {
        const x =
          padX + (idx / (points.length - 1)) * (width - padX * 2);
        const y = yFor(pt.rating);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const yTicks = [minRating, Math.round((minRating + maxRating) / 2), maxRating];

  return (
    <div className="rounded-2xl border border-border bg-surface p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-white">Rating History</h2>
        <div className="flex items-center gap-4 font-mono text-xs">
          {SERIES.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-zinc-300">{s.label}</span>
            </div>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label="Rating history chart"
      >
        {yTicks.map((val, idx) => {
          const y = yFor(val);
          return (
            <g key={idx}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#272732"
                strokeDasharray="4 4"
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                fill="#71717a"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {val}
              </text>
            </g>
          );
        })}

        {SERIES.map((s) => {
          const pts = ratingHistory?.[s.key] || [];
          const d = buildPath(pts);
          if (!d) return null;
          return (
            <path
              key={s.key}
              d={d}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
    </div>
  );
}
