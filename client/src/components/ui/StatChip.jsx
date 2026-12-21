export default function StatChip({
  label,
  value,
  accentColor = '#00ff88',
  icon: Icon = null,
  className = '',
}) {
  return (
    <div
      className={`clip-angular-sm flex items-center gap-2.5 border border-white/10 bg-panel/85 px-3 py-2 ${className}`}
    >
      {Icon && (
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-white/5"
          style={{ color: accentColor }}
        >
          <Icon className="h-4 w-4" />
        </span>
      )}
      <div className="min-w-0">
        <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">{label}</p>
        <p className="truncate font-display text-sm font-bold text-white" style={{ color: accentColor }}>
          {value}
        </p>
      </div>
    </div>
  );
}
