import { motion, useReducedMotion } from 'framer-motion';

export default function AngularCard({
  children,
  className = '',
  innerClassName = '',
  tierTheme = null,
  hoverable = false,
  variant = 'default',
  size = 'md',
  style = {},
  onClick,
  ...rest
}) {
  const prefersReduced = useReducedMotion();

  const clipClass =
    size === 'sm' ? 'clip-angular-sm' : size === 'lg' ? 'clip-angular-lg' : 'clip-angular';

  const borderColor = tierTheme?.border
    ? tierTheme.border
    : variant === 'hero'
      ? 'rgba(0, 255, 136, 0.35)'
      : 'rgba(255, 255, 255, 0.1)';

  const bgGradient = tierTheme?.gradient
    ? tierTheme.gradient
    : variant === 'hero'
      ? 'linear-gradient(135deg, rgba(16, 22, 30, 0.96), rgba(11, 11, 18, 0.98))'
      : 'linear-gradient(160deg, rgba(22, 23, 34, 0.94), rgba(12, 13, 20, 0.97))';

  const boxShadow = tierTheme?.glow
    ? `0 0 28px -8px ${tierTheme.glow}`
    : variant === 'hero'
      ? '0 0 36px -12px rgba(0, 255, 136, 0.35)'
      : '0 12px 30px -16px rgba(0, 0, 0, 0.8)';

  const Component = hoverable && !prefersReduced ? motion.div : 'div';
  const motionProps =
    hoverable && !prefersReduced
      ? {
          whileHover: { y: -3, transition: { duration: 0.16, ease: 'easeOut' } },
          whileTap: onClick ? { scale: 0.99 } : undefined,
        }
      : {};

  return (
    <Component
      onClick={onClick}
      className={`${clipClass} relative p-[1px] transition-shadow ${className}`}
      style={{
        background: `linear-gradient(135deg, ${borderColor}, rgba(255,255,255,0.06))`,
        boxShadow,
        ...style,
      }}
      {...motionProps}
      {...rest}
    >
      <div
        className={`${clipClass} relative h-full w-full ${innerClassName}`}
        style={{ background: bgGradient }}
      >
        {children}
      </div>
    </Component>
  );
}
