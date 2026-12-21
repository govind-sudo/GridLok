import { Lock } from 'lucide-react';
import { getAvatarById, getFrameTheme } from '../../config/avatars';

const SIZES = {
  xs: { box: 'h-8 w-8', lv: 'text-[8px] px-1 -bottom-1 -right-1', pad: 'p-0.5' },
  sm: { box: 'h-10 w-10', lv: 'text-[9px] px-1 -bottom-1 -right-1', pad: 'p-[3px]' },
  md: { box: 'h-14 w-14', lv: 'text-[10px] px-1.5 -bottom-1 -right-1', pad: 'p-1' },
  lg: { box: 'h-20 w-20', lv: 'text-[11px] px-1.5 -bottom-1.5 -right-1.5', pad: 'p-1.5' },
  xl: { box: 'h-28 w-28', lv: 'text-xs px-2 -bottom-1.5 -right-1.5', pad: 'p-2' },
};

function CharacterArtwork({ avatar }) {
  const [bg, accent, eye] = avatar.palette;
  const archetype = avatar.archetype;

  return (
    <svg viewBox="0 0 64 64" className="h-full w-full">
      <defs>
        <radialGradient id={`bg-${avatar.id}`} cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor={accent} stopOpacity="0.35" />
          <stop offset="100%" stopColor={bg} />
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill={`url(#bg-${avatar.id})`} />
      {/* Subtle tactical backdrop lines */}
      <path d="M0 48 L18 32 M64 48 L46 32" stroke={accent} strokeOpacity="0.2" strokeWidth="1.5" />

      {/* Ears / Horns / Antennae per archetype */}
      {(archetype === 'wolf' || archetype === 'fox' || archetype === 'cat' || archetype === 'tiger') && (
        <path
          d={
            archetype === 'cat'
              ? 'M16 26 L14 10 L27 20 Z M48 26 L50 10 L37 20 Z'
              : 'M14 28 L12 8 L28 18 Z M50 28 L52 8 L36 18 Z'
          }
          fill={accent}
        />
      )}
      {(archetype === 'oni' || archetype === 'dragon') && (
        <path
          d="M17 22 L10 6 L25 16 Z M47 22 L54 6 L39 16 Z"
          fill={eye}
        />
      )}
      {archetype === 'bot' && (
        <>
          <line x1="32" y1="6" x2="32" y2="15" stroke={eye} strokeWidth="2.5" />
          <circle cx="32" cy="6" r="3" fill={eye} />
        </>
      )}
      {archetype === 'mecha' && (
        <path d="M12 30 L12 16 L18 12 M52 30 L52 16 L46 12" fill="none" stroke={accent} strokeWidth="3" />
      )}

      {/* Shoulders */}
      <path d="M10 64 L16 47 L48 47 L54 64 Z" fill="#0d0e16" stroke={accent} strokeWidth="1.5" />

      {/* Head / Helmet silhouette */}
      {archetype === 'hacker' ? (
        <path d="M16 46 L14 25 L24 12 L40 12 L50 25 L48 46 Z" fill="#10121c" stroke={accent} strokeWidth="2" />
      ) : archetype === 'raven' ? (
        <path d="M18 44 L17 22 L32 11 L47 22 L46 44 Z" fill="#121420" stroke={accent} strokeWidth="2" />
      ) : (
        <polygon points="32,13 48,22 45,45 32,51 19,45 16,22" fill="#12141e" stroke={accent} strokeWidth="2" />
      )}

      {/* Eyes / Visor / Beak */}
      {archetype === 'visor' || archetype === 'mecha' ? (
        <polygon points="18,26 46,26 43,34 21,34" fill={eye} />
      ) : archetype === 'bot' ? (
        <>
          <rect x="19" y="25" width="26" height="10" rx="3" fill="#06070c" stroke={accent} strokeWidth="1.2" />
          <circle cx="26" cy="30" r="2.8" fill={eye} />
          <circle cx="38" cy="30" r="2.8" fill={eye} />
        </>
      ) : archetype === 'owl' ? (
        <>
          <circle cx="25" cy="29" r="5" fill="#08090f" stroke={eye} strokeWidth="2" />
          <circle cx="39" cy="29" r="5" fill="#08090f" stroke={eye} strokeWidth="2" />
          <polygon points="32,33 29,39 35,39" fill={eye} />
        </>
      ) : archetype === 'raven' ? (
        <>
          <polygon points="22,26 28,28 24,31" fill={eye} />
          <polygon points="42,26 36,28 40,31" fill={eye} />
          <polygon points="32,31 27,39 37,39" fill={accent} />
        </>
      ) : (
        <>
          <polygon points="20,27 28,29 23,33" fill={eye} />
          <polygon points="44,27 36,29 41,33" fill={eye} />
          {archetype === 'tiger' && (
            <path d="M22 19 L25 23 M42 19 L39 23 M32 16 L32 22" stroke={accent} strokeWidth="2" />
          )}
          {(archetype === 'fox' || archetype === 'wolf') && (
            <polygon points="32,36 29,40 35,40" fill={accent} />
          )}
          {archetype === 'oni' && (
            <path d="M24 41 L28 38 L32 41 L36 38 L40 41" fill="none" stroke={eye} strokeWidth="2" />
          )}
        </>
      )}

      {/* Collar emblem */}
      <polygon points="32,51 36,56 32,61 28,56" fill={eye} fillOpacity="0.9" />
    </svg>
  );
}

function FrameOverlay({ frameTier, primary, secondary }) {
  switch (frameTier) {
    case 'solar-flare':
      return (
        <svg viewBox="0 0 80 80" className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)]">
          <polygon points="40,1 74,17 74,63 40,79 6,63 6,17" fill="none" stroke={primary} strokeWidth="2.4" />
          <path d="M24 5 L40 0 L56 5 M24 75 L40 80 L56 75" fill="none" stroke={secondary} strokeWidth="2.2" />
          <polygon points="4,40 10,34 10,46" fill={secondary} />
          <polygon points="76,40 70,34 70,46" fill={secondary} />
        </svg>
      );
    case 'conqueror':
      return (
        <svg viewBox="0 0 80 80" className="pointer-events-none absolute -inset-1.5 h-[calc(100%+12px)] w-[calc(100%+12px)]">
          <polygon points="40,1 74,16 74,64 40,79 6,64 6,16" fill="none" stroke={primary} strokeWidth="2.4" />
          <path d="M22 6 L40 1 L58 6 M2 26 L8 40 L2 54 M78 26 L72 40 L78 54" fill="none" stroke={secondary} strokeWidth="2.4" />
        </svg>
      );
    case 'ace':
      return (
        <svg viewBox="0 0 80 80" className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)]">
          <path d="M6 18 L18 6 L62 6 L74 18 M6 62 L18 74 L62 74 L74 62" fill="none" stroke={primary} strokeWidth="2.6" />
          <path d="M2 24 L2 56 M78 24 L78 56" stroke={secondary} strokeWidth="2.4" />
        </svg>
      );
    case 'crown':
      return (
        <svg viewBox="0 0 80 80" className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)]">
          <polygon points="40,2 75,14 75,66 40,78 5,66 5,14" fill="none" stroke={primary} strokeWidth="2.2" />
          <polygon points="32,4 40,0 48,4" fill={secondary} />
        </svg>
      );
    case 'diamond':
    case 'platinum':
      return (
        <svg viewBox="0 0 80 80" className="pointer-events-none absolute -inset-0.5 h-[calc(100%+4px)] w-[calc(100%+4px)]">
          <polygon points="14,2 66,2 78,14 78,66 66,78 14,78 2,66 2,14" fill="none" stroke={primary} strokeWidth="2.2" />
          <circle cx="14" cy="14" r="2" fill={secondary} />
          <circle cx="66" cy="14" r="2" fill={secondary} />
        </svg>
      );
    default:
      return null;
  }
}

export default function Avatar({
  avatarId = 'bronze-01',
  frameTier = 'bronze',
  level = null,
  size = 'md',
  locked = false,
  className = '',
}) {
  const avatar = getAvatarById(avatarId);
  const theme = getFrameTheme(frameTier);
  const dims = SIZES[size] || SIZES.md;

  return (
    <div className={`relative inline-flex shrink-0 ${dims.box} ${className}`}>
      <div
        className={`clip-angular-sm relative h-full w-full overflow-hidden ${dims.pad}`}
        style={{
          background: `linear-gradient(135deg, ${theme.primary}, ${theme.secondary})`,
          boxShadow: `0 0 14px ${theme.glow}`,
        }}
      >
        <div className={`clip-angular-sm h-full w-full overflow-hidden bg-obsidian ${locked ? 'opacity-35 grayscale' : ''}`}>
          <CharacterArtwork avatar={avatar} />
        </div>
      </div>

      <FrameOverlay frameTier={frameTier} primary={theme.primary} secondary={theme.secondary} />

      {locked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
          <Lock className="h-4 w-4 text-zinc-200" />
        </div>
      )}

      {level !== null && level !== undefined && !locked && (
        <span
          className={`clip-angular-sm absolute z-10 border bg-obsidian font-display font-bold text-white shadow ${dims.lv}`}
          style={{ borderColor: theme.primary, color: theme.accentText }}
        >
          {level}
        </span>
      )}
    </div>
  );
}
