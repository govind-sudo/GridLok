import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Award, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';

const TONE_MAP = {
  badge: {
    border: 'border-amber-400/60',
    glow: '0 0 28px rgba(251, 191, 36, 0.35)',
    icon: Award,
    color: 'text-amber-300',
  },
  success: {
    border: 'border-neon-green/60',
    glow: '0 0 24px rgba(0, 255, 136, 0.3)',
    icon: CheckCircle2,
    color: 'text-neon-green',
  },
  error: {
    border: 'border-rose-500/60',
    glow: '0 0 24px rgba(244, 63, 94, 0.3)',
    icon: AlertTriangle,
    color: 'text-rose-400',
  },
  info: {
    border: 'border-cyan-400/60',
    glow: '0 0 24px rgba(34, 211, 238, 0.3)',
    icon: Info,
    color: 'text-cyan-300',
  },
};

export default function ToastContainer({ toasts = [], onDismiss }) {
  const prefersReduced = useReducedMotion();

  return (
    <div className="pointer-events-none fixed right-4 top-20 z-[80] flex w-full max-w-sm flex-col gap-2.5 sm:right-6">
      <AnimatePresence>
        {toasts.map((t) => {
          const style = TONE_MAP[t.type] || TONE_MAP.info;
          const Icon = style.icon;
          return (
            <motion.div
              key={t.id}
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 40, scale: 0.95 }}
              animate={prefersReduced ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 40, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className={`clip-angular-sm pointer-events-auto flex items-start gap-3 border bg-surface/95 px-4 py-3 backdrop-blur-md ${style.border}`}
              style={{ boxShadow: style.glow }}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.color}`} />
              <div className="min-w-0 flex-1">
                {t.title && (
                  <p className={`font-hud text-xs font-bold uppercase tracking-wider ${style.color}`}>
                    {t.title}
                  </p>
                )}
                <p className="text-xs text-zinc-200">{t.message}</p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss?.(t.id)}
                className="text-zinc-500 transition hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
