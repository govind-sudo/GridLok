import { motion, useReducedMotion } from 'framer-motion';
import { playSound } from '../../utils/sound';

const VARIANT_CLASSES = {
  primary:
    'bg-neon-green text-obsidian font-bold shadow-[0_0_24px_rgba(0,255,136,0.35)] hover:brightness-110',
  purple:
    'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white font-bold shadow-[0_0_24px_rgba(168,85,247,0.4)] hover:brightness-110',
  danger:
    'bg-rose-600 text-white font-bold shadow-[0_0_22px_rgba(244,63,94,0.4)] hover:bg-rose-500',
  ghost:
    'bg-panel/90 text-zinc-100 border border-white/15 font-semibold hover:border-neon-green/50 hover:text-white',
  tier:
    'text-obsidian font-bold',
};

const SIZE_CLASSES = {
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-7 py-3.5 text-base tracking-wider',
};

export default function GlowButton({
  children,
  variant = 'primary',
  size = 'md',
  tierTheme = null,
  sound = true,
  className = '',
  disabled = false,
  onClick,
  type = 'button',
  ...rest
}) {
  const prefersReduced = useReducedMotion();

  const handleClick = (e) => {
    if (disabled) return;
    if (sound) playSound('click');
    onClick?.(e);
  };

  const tierStyle =
    variant === 'tier' && tierTheme
      ? {
          background: `linear-gradient(135deg, ${tierTheme.primary}, ${tierTheme.secondary})`,
          boxShadow: `0 0 24px ${tierTheme.glow}`,
        }
      : undefined;

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      whileHover={!disabled && !prefersReduced ? { scale: 1.02 } : undefined}
      whileTap={!disabled && !prefersReduced ? { scale: 0.96 } : undefined}
      className={`clip-angular-sm relative inline-flex items-center justify-center gap-2 overflow-hidden font-hud uppercase tracking-wide transition disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      style={tierStyle}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </motion.button>
  );
}
