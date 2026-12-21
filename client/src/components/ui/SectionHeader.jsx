export default function SectionHeader({
  kicker,
  title,
  action = null,
  accentColor = '#00ff88',
  className = '',
}) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-3 ${className}`}>
      <div className="flex items-start gap-3">
        <span
          className="mt-1 h-7 w-1.5 -skew-x-12 rounded-sm"
          style={{ backgroundColor: accentColor, boxShadow: `0 0 12px ${accentColor}` }}
        />
        <div>
          {kicker && (
            <p
              className="font-mono text-[11px] font-bold uppercase tracking-[0.2em]"
              style={{ color: accentColor }}
            >
              {kicker}
            </p>
          )}
          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white sm:text-2xl">
            {title}
          </h2>
        </div>
      </div>
      {action}
    </div>
  );
}
