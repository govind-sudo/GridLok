import { getLevelInfo } from '@config/progression.js';
import { motion, useReducedMotion } from 'framer-motion';
import { Swords } from 'lucide-react';
import { useEffect } from 'react';
import { playSound } from '../../utils/sound';
import { getRankInfo } from '../../utils/tiers';
import AngularCard from '../ui/AngularCard';
import Avatar from '../ui/Avatar';
import RankCrest from '../ui/RankCrest';

export default function MatchFoundSplash({ matchState, me, opp, preCountdown, soundEnabled }) {
  const prefersReduced = useReducedMotion();
  const myRank = getRankInfo(me.ratingBefore || 1200);
  const oppRank = getRankInfo(opp.ratingBefore || 1200);
  const myLv = getLevelInfo(me.xp || 0).level;
  const oppLv = getLevelInfo(opp.xp || 0).level;

  useEffect(() => {
    playSound('countdown', soundEnabled);
  }, [preCountdown, soundEnabled]);

  const countText = preCountdown <= 1 ? 'FIGHT!' : String(preCountdown);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-4xl items-center justify-center px-4 py-8">
      <motion.div
        key={preCountdown}
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -6, 6, -3, 3, 0], y: [0, 3, -3, 2, 0] }
        }
        transition={{ duration: 0.28 }}
        className="w-full"
      >
        <AngularCard
          variant="hero"
          size="lg"
          innerClassName="overflow-hidden px-5 py-10 text-center sm:px-10"
        >
          <span className="clip-blade inline-flex items-center gap-2 bg-neon-green px-4 py-1 font-display text-xs font-black uppercase tracking-widest text-obsidian">
            <Swords className="h-3.5 w-3.5" />
            Match Found · {matchState.timeControl?.toUpperCase()}
            {!matchState.isRated ? ' (UNRATED)' : ''}
          </span>

          <div className="mt-8 grid items-center gap-6 sm:grid-cols-[1fr_auto_1fr]">
            {/* Left Side: Player */}
            <motion.div
              initial={prefersReduced ? false : { x: -70, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            >
              <AngularCard tierTheme={myRank.theme} size="sm" innerClassName="p-5">
                <div className="flex flex-col items-center">
                  <Avatar
                    avatarId={me.avatarId || 'bronze-01'}
                    frameTier={me.frameTier || 'bronze'}
                    level={myLv}
                    size="lg"
                  />
                  <h3 className="mt-3 font-display text-xl font-black uppercase text-white">
                    {me.username}
                  </h3>
                  <p
                    className="font-mono text-xs font-bold"
                    style={{ color: myRank.theme.accentText }}
                  >
                    {myRank.label} · {me.ratingBefore || 1200} Elo
                  </p>
                  <div className="mt-3">
                    <RankCrest rating={me.ratingBefore || 1200} size="sm" />
                  </div>
                </div>
              </AngularCard>
            </motion.div>

            {/* Center VS */}
            <motion.div
              initial={prefersReduced ? false : { scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col items-center"
            >
              <div className="clip-angular flex h-16 w-16 items-center justify-center border border-neon-purple/60 bg-gradient-to-br from-purple-600/40 to-emerald-500/20 shadow-neon-purple">
                <span className="font-display text-2xl font-black italic text-white">VS</span>
              </div>
            </motion.div>

            {/* Right Side: Opponent */}
            <motion.div
              initial={prefersReduced ? false : { x: 70, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            >
              <AngularCard tierTheme={oppRank.theme} size="sm" innerClassName="p-5">
                <div className="flex flex-col items-center">
                  <Avatar
                    avatarId={opp.avatarId || (opp.isBot ? 'platinum-03' : 'bronze-01')}
                    frameTier={opp.frameTier || (opp.isBot ? 'platinum' : 'bronze')}
                    level={oppLv}
                    size="lg"
                  />
                  <h3 className="mt-3 font-display text-xl font-black uppercase text-white">
                    {opp.username}
                  </h3>
                  <p
                    className="font-mono text-xs font-bold"
                    style={{ color: oppRank.theme.accentText }}
                  >
                    {oppRank.label} · {opp.ratingBefore || 1200} Elo
                  </p>
                  <div className="mt-3">
                    <RankCrest rating={opp.ratingBefore || 1200} size="sm" />
                  </div>
                </div>
              </AngularCard>
            </motion.div>
          </div>

          <div className="mt-9">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-zinc-400">
              Arena Locking In
            </p>
            <motion.div
              key={countText}
              initial={prefersReduced ? false : { scale: 1.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.25 }}
              className={`mt-2 font-display text-5xl font-black tracking-wider sm:text-6xl ${
                preCountdown <= 1 ? 'text-neon-green' : 'text-white'
              }`}
              style={{ textShadow: '0 0 28px rgba(0, 255, 136, 0.5)' }}
            >
              {countText}
            </motion.div>
          </div>
        </AngularCard>
      </motion.div>
    </div>
  );
}
