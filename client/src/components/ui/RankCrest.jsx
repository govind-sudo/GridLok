import { getRankInfo } from '../../utils/tiers';

const SIZE_MAP = {
  xs: { svg: 24, text: 'text-[11px]', pip: 'w-1.5 h-1' },
  sm: { svg: 34, text: 'text-xs', pip: 'w-2 h-1' },
  md: { svg: 48, text: 'text-sm', pip: 'w-2.5 h-1.5' },
  lg: { svg: 72, text: 'text-base', pip: 'w-3.5 h-1.5' },
  xl: { svg: 108, text: 'text-xl', pip: 'w-4 h-2' },
};

function CrestArtwork({ tierId, primary, secondary }) {
  switch (tierId) {
    case 'bronze':
      return (
        <>
          <polygon points="32,6 54,16 50,42 32,58 14,42 10,16" fill="#18120c" stroke={primary} strokeWidth="2.6" />
          <polygon points="32,14 44,21 41,38 32,48 23,38 20,21" fill={primary} fillOpacity="0.22" />
          <path d="M22 30 L32 38 L42 30" fill="none" stroke={secondary} strokeWidth="3.2" strokeLinecap="square" />
        </>
      );
    case 'silver':
      return (
        <>
          <polygon points="32,5 56,15 52,43 32,59 12,43 8,15" fill="#11161f" stroke={primary} strokeWidth="2.6" />
          <polygon points="32,11 48,19 45,40 32,52 19,40 16,19" fill="none" stroke={secondary} strokeOpacity="0.6" strokeWidth="1.5" />
          <path d="M21 26 L32 34 L43 26 M21 35 L32 43 L43 35" fill="none" stroke={primary} strokeWidth="2.8" />
        </>
      );
    case 'gold':
      return (
        <>
          <path d="M6 20 L16 14 L18 32 L10 38 Z M58 20 L48 14 L46 32 L54 38 Z" fill={secondary} fillOpacity="0.45" />
          <polygon points="32,5 55,15 51,43 32,59 13,43 9,15" fill="#1c1506" stroke={primary} strokeWidth="2.8" />
          <polygon points="32,16 40,29 32,43 24,29" fill={primary} />
          <path d="M20 40 L32 49 L44 40" fill="none" stroke="#fef08a" strokeWidth="2.4" />
        </>
      );
    case 'platinum':
      return (
        <>
          <path d="M4 18 L15 11 L15 36 L6 42 Z M60 18 L49 11 L49 36 L58 42 Z" fill={secondary} fillOpacity="0.55" />
          <polygon points="32,4 54,17 54,44 32,59 10,44 10,17" fill="#051f19" stroke={primary} strokeWidth="2.8" />
          <polygon points="32,14 44,24 44,38 32,48 20,38 20,24" fill={primary} fillOpacity="0.22" stroke={primary} strokeWidth="1.8" />
          <polygon points="32,21 39,30 32,39 25,30" fill="#a7f3d0" />
        </>
      );
    case 'diamond':
      return (
        <>
          <path d="M3 16 L16 10 L17 39 L7 45 Z M61 16 L48 10 L47 39 L57 45 Z" fill={primary} fillOpacity="0.5" />
          <polygon points="32,4 55,16 50,45 32,60 14,45 9,16" fill="#071a2d" stroke={primary} strokeWidth="2.8" />
          <polygon points="32,11 45,28 32,48 19,28" fill={secondary} fillOpacity="0.35" stroke="#e0f2fe" strokeWidth="1.8" />
          <polygon points="32,17 39,28 32,40 25,28" fill="#e0f2fe" />
        </>
      );
    case 'crown':
      return (
        <>
          <path d="M18 14 L24 4 L32 12 L40 4 L46 14" fill={primary} stroke="#f5d0fe" strokeWidth="1.6" />
          <path d="M3 20 L14 14 L15 41 L5 46 Z M61 20 L50 14 L49 41 L59 46 Z" fill={secondary} fillOpacity="0.5" />
          <polygon points="32,10 54,19 50,46 32,60 14,46 10,19" fill="#180828" stroke={primary} strokeWidth="2.8" />
          <polygon points="32,20 42,32 32,46 22,32" fill={primary} stroke="#f5d0fe" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="4" fill="#fff" />
        </>
      );
    case 'ace':
      return (
        <>
          <path d="M2 14 L16 8 L18 44 L4 48 Z M62 14 L48 8 L46 44 L60 48 Z" fill={primary} fillOpacity="0.6" />
          <path d="M20 12 L32 3 L44 12" fill="none" stroke="#fda4af" strokeWidth="2.5" />
          <polygon points="32,7 55,18 49,47 32,61 15,47 9,18" fill="#200610" stroke={primary} strokeWidth="3" />
          <polygon points="32,16 37,27 49,29 40,37 42,49 32,43 22,49 24,37 15,29 27,27" fill={secondary} stroke="#fff" strokeWidth="1.2" />
        </>
      );
    case 'conqueror':
    default:
      return (
        <>
          <circle cx="32" cy="32" r="28" fill="none" stroke={primary} strokeOpacity="0.45" strokeDasharray="5 3" strokeWidth="2" />
          <path d="M1 18 L15 8 L17 44 L4 50 Z M63 18 L49 8 L47 44 L60 50 Z" fill={primary} fillOpacity="0.72" />
          <path d="M16 14 L23 3 L32 10 L41 3 L48 14" fill={primary} stroke="#ffffff" strokeWidth="1.6" />
          <polygon points="32,9 54,19 48,47 32,61 16,47 10,19" fill="#241007" stroke={primary} strokeWidth="3" />
          <polygon points="32,17 41,30 32,46 23,30" fill={secondary} stroke="#fef08a" strokeWidth="2" />
          <circle cx="32" cy="30" r="4.5" fill="#ffffff" />
        </>
      );
  }
}

export default function RankCrest({
  rating = 1200,
  leaderboardRank = null,
  size = 'md',
  showLabel = false,
  showPips = true,
  showProgress = false,
  className = '',
}) {
  const rank = getRankInfo(rating, leaderboardRank);
  const dims = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <div
        className="relative inline-flex shrink-0 flex-col items-center justify-center"
        title={`${rank.label} (${rank.rating} Elo)`}
      >
        <div
          className="relative flex items-center justify-center"
          style={{
            width: dims.svg,
            height: dims.svg,
            filter: `drop-shadow(0 0 ${size === 'xl' || size === 'lg' ? 14 : 7}px ${rank.theme.glow})`,
          }}
        >
          <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible">
            <CrestArtwork
              tierId={rank.tierId}
              primary={rank.theme.primary}
              secondary={rank.theme.secondary}
            />
          </svg>
          {rank.hasShinyFx && (
            <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-full opacity-40">
              <span className="block h-full w-1/2 animate-sheen bg-gradient-to-r from-transparent via-white/70 to-transparent" />
            </span>
          )}
        </div>

        {showPips && rank.divisionIndex > 0 && (
          <div className="-mt-1 flex items-center gap-0.5">
            {[1, 2, 3].map((pip) => (
              <span
                key={pip}
                className={`${dims.pip} rounded-sm transition`}
                style={{
                  backgroundColor: pip <= rank.divisionIndex ? rank.theme.primary : 'rgba(255,255,255,0.14)',
                  boxShadow: pip <= rank.divisionIndex ? `0 0 6px ${rank.theme.glow}` : 'none',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {(showLabel || showProgress) && (
        <div className="min-w-0">
          {showLabel && (
            <div className="flex items-center gap-1.5">
              <span
                className={`font-display font-bold tracking-wider uppercase ${dims.text}`}
                style={{ color: rank.theme.accentText }}
              >
                {rank.label}
              </span>
            </div>
          )}

          {showProgress && (
            <div className="mt-1 w-full min-w-[150px] max-w-[220px]">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full transition-all duration-500"
                  style={{
                    width: `${rank.progressPct}%`,
                    background: `linear-gradient(90deg, ${rank.theme.secondary}, ${rank.theme.primary})`,
                    boxShadow: `0 0 10px ${rank.theme.glow}`,
                  }}
                />
              </div>
              <p className="mt-1 font-mono text-[10px] text-zinc-400">
                {rank.pointsToPromote > 0
                  ? `+${rank.pointsToPromote} rating to promote (${rank.nextLabel})`
                  : rank.tierId === 'conqueror'
                    ? `Apex Top #${rank.leaderboardRank} Worldwide`
                    : 'Reach Top 100 for Conqueror'}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
