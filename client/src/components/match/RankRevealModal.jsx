import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { useEffect } from 'react';
import { playSound } from '../../utils/sound';
import { getRankInfo } from '../../utils/tiers';
import AngularCard from '../ui/AngularCard';
import GlowButton from '../ui/GlowButton';
import RankCrest from '../ui/RankCrest';

export default function RankRevealModal({
  beforeRating,
  afterRating,
  direction,
  soundEnabled,
  onClose,
}) {
  const prefersReduced = useReducedMotion();
  const isUp = direction > 0;
  const oldInfo = getRankInfo(beforeRating);
  const newInfo = getRankInfo(afterRating);

  useEffect(() => {
    playSound(isUp ? 'rankUp' : 'rankDown', soundEnabled);
  }, [isUp, soundEnabled]);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 px-4 backdrop-blur-md">
      <motion.div
        initial={prefersReduced ? false : { scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        <AngularCard
          variant="hero"
          tierTheme={newInfo.theme}
          size="lg"
          innerClassName="p-8 text-center"
        >
          <span
            className="clip-blade inline-flex items-center gap-1.5 px-4 py-1 font-display text-xs font-black uppercase text-obsidian"
            style={{ backgroundColor: newInfo.theme.primary }}
          >
            {isUp ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
            {isUp ? 'Rank Promoted' : 'Rank Adjusted'}
          </span>

          <h2 className="mt-4 font-display text-3xl font-black uppercase tracking-wide text-white">
            {newInfo.label}
          </h2>
          <p className="mt-1 font-mono text-xs text-zinc-400">
            {oldInfo.label} ({beforeRating}) → {newInfo.label} ({afterRating})
          </p>

          <motion.div
            initial={prefersReduced ? false : { rotateY: 90, scale: 0.6 }}
            animate={{ rotateY: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            className="my-7 flex justify-center"
          >
            <RankCrest rating={afterRating} size="xl" showPips />
          </motion.div>

          <GlowButton
            variant="tier"
            tierTheme={newInfo.theme}
            size="md"
            onClick={onClose}
            className="w-full"
          >
            Continue to Match Report
          </GlowButton>
        </AngularCard>
      </motion.div>
    </div>
  );
}
