import { BADGE_CATALOG } from '@config/progression.js';
import { motion, useReducedMotion } from 'framer-motion';
import { Award, Download, Home, RotateCcw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRankInfo, isRankUp } from '../../utils/tiers';
import AngularCard from '../ui/AngularCard';
import Avatar from '../ui/Avatar';
import { ClassBadge, DifficultyIntensity } from '../ui/ClassIcon';
import GlowButton from '../ui/GlowButton';
import RankCrest from '../ui/RankCrest';
import RankRevealModal from './RankRevealModal';

function formatSolveMs(ms) {
  if (ms === null || ms === undefined) return '—';
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function downloadShareCard({ matchState, me, opp, headline }) {
  const canvas = document.createElement('canvas');
  canvas.width = 1000;
  canvas.height = 520;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 1000, 520);
  grad.addColorStop(0, '#07070b');
  grad.addColorStop(0.55, '#131426');
  grad.addColorStop(1, '#091a16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1000, 520);

  ctx.strokeStyle = headline === 'VICTORY' ? '#00ff88' : headline === 'DEFEAT' ? '#f43f5e' : '#fbbf24';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 960, 480);

  ctx.fillStyle = '#00ff88';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`GRIDLOK // ${(matchState.timeControl || 'RAPID').toUpperCase()} ARENA`, 56, 70);

  ctx.fillStyle = headline === 'VICTORY' ? '#00ff88' : headline === 'DEFEAT' ? '#fb7185' : '#fde047';
  ctx.font = '900 66px sans-serif';
  ctx.fillText(headline, 56, 155);

  ctx.fillStyle = '#e4e4e7';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${me.username} (${me.score ?? 0} pts)`, 56, 250);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('VS', 56, 298);
  ctx.fillStyle = '#c084fc';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${opp.username} (${opp.score ?? 0} pts)`, 56, 350);

  if (matchState.isRated) {
    const delta = (me.ratingAfter ?? 1200) - (me.ratingBefore ?? 1200);
    ctx.fillStyle = delta >= 0 ? '#00ff88' : '#fb7185';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(
      `RATING: ${me.ratingBefore} -> ${me.ratingAfter} (${delta >= 0 ? '+' : ''}${delta})`,
      56,
      435
    );
  }

  ctx.fillStyle = '#71717a';
  ctx.font = '16px monospace';
  ctx.fillText('gridlok.arena // Competitive DSA', 56, 475);

  const link = document.createElement('a');
  link.download = `gridlok-${matchState.matchId || 'result'}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function MatchResultView({
  matchState,
  viewerSlot,
  oppSlot,
  me,
  opp,
  reasonLabel,
  soundEnabled,
}) {
  const prefersReduced = useReducedMotion();
  const isDraw = matchState.winnerSlot === null || matchState.winnerSlot === undefined;
  const isVictory = !isDraw && matchState.winnerSlot === viewerSlot;
  const headline = isDraw ? 'DRAW' : isVictory ? 'VICTORY' : 'DEFEAT';
  const headlineColor = isDraw
    ? 'text-amber-300'
    : isVictory
      ? 'text-neon-green'
      : 'text-rose-400';

  const startRating = me.ratingBefore ?? 1200;
  const endRating = me.ratingAfter ?? startRating;
  const rankDirection = matchState.isRated ? isRankUp(startRating, endRating) : 0;

  const [displayRating, setDisplayRating] = useState(startRating);
  const [showRankModal, setShowRankModal] = useState(rankDirection !== 0);

  useEffect(() => {
    if (startRating === endRating) {
      setDisplayRating(endRating);
      return;
    }
    let frame = 0;
    const totalFrames = 28;
    const id = setInterval(() => {
      frame += 1;
      const t = Math.min(1, frame / totalFrames);
      setDisplayRating(Math.round(startRating + (endRating - startRating) * t));
      if (frame >= totalFrames) clearInterval(id);
    }, 28);
    return () => clearInterval(id);
  }, [startRating, endRating]);

  const myRank = getRankInfo(endRating);
  const oppRank = getRankInfo(opp.ratingAfter ?? opp.ratingBefore ?? 1200);
  const myBadges = (me.newBadges || []).map(
    (id) => BADGE_CATALOG.find((b) => b.id === id) || { id, name: id }
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {showRankModal && rankDirection !== 0 && (
        <RankRevealModal
          beforeRating={startRating}
          afterRating={endRating}
          direction={rankDirection}
          soundEnabled={soundEnabled}
          onClose={() => setShowRankModal(false)}
        />
      )}

      <AngularCard variant="hero" tierTheme={myRank.theme} size="lg" innerClassName="p-6 text-center sm:p-8">
        <span className="font-mono text-xs font-bold uppercase tracking-[0.25em] text-zinc-400">
          {matchState.timeControl?.toUpperCase()} ARENA RESULT
          {!matchState.isRated ? ' · UNRATED' : ''}
        </span>

        <motion.h1
          initial={prefersReduced ? false : { scale: 0.75, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.35 }}
          className={`mt-2 font-display text-4xl font-black uppercase tracking-wider sm:text-6xl ${headlineColor}`}
        >
          {headline}
        </motion.h1>
        <p className="mt-1 font-mono text-xs text-zinc-400">{reasonLabel}</p>

        {/* XP & New Badges Strip */}
        {(me.xpEarned > 0 || myBadges.length > 0) && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {me.xpEarned > 0 && (
              <span className="clip-angular-sm inline-flex items-center gap-1.5 border border-cyan-400/45 bg-cyan-400/10 px-3.5 py-1 font-mono text-xs font-bold text-cyan-300">
                <Sparkles className="h-3.5 w-3.5" />
                +{me.xpEarned} XP Earned
              </span>
            )}
            {myBadges.map((b) => (
              <span
                key={b.id}
                className="clip-angular-sm inline-flex items-center gap-1.5 border border-amber-400/50 bg-amber-400/10 px-3.5 py-1 font-mono text-xs font-bold text-amber-300"
              >
                <Award className="h-3.5 w-3.5" />
                Unlocked: {b.name}
              </span>
            ))}
          </div>
        )}

        {/* Both Sides Summary Cards */}
        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          {[
            { label: 'YOU', data: me, rank: myRank, ratingDisp: displayRating, border: 'border-neon-green/45' },
            { label: 'OPPONENT', data: opp, rank: oppRank, ratingDisp: opp.ratingAfter ?? opp.ratingBefore ?? 1200, border: 'border-neon-purple/45' },
          ].map((side) => (
            <div
              key={side.label}
              className={`clip-angular-sm border bg-panel/90 p-5 text-left ${side.border}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-zinc-400">
                  {side.label}
                </span>
                <span className="font-mono text-[11px] text-zinc-400">
                  Wrong submissions: {side.data.wrongSubmissions ?? 0}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    avatarId={side.data.avatarId || 'bronze-01'}
                    frameTier={side.data.frameTier || 'bronze'}
                    size="md"
                  />
                  <div>
                    <p className="font-display text-lg font-black uppercase text-white">
                      {side.data.username}
                    </p>
                    <p
                      className="font-hud text-xs font-bold uppercase"
                      style={{ color: side.rank.theme.accentText }}
                    >
                      {side.rank.label}
                    </p>
                  </div>
                </div>
                <RankCrest rating={side.data.ratingAfter ?? side.data.ratingBefore ?? 1200} size="sm" />
              </div>

              <div className="mt-4 flex items-baseline justify-between border-t border-white/10 pt-3">
                <span className="font-display text-2xl font-black text-white">
                  {side.data.score ?? 0} pts
                </span>
                {matchState.isRated ? (
                  <span className="font-mono text-sm">
                    <span className="text-zinc-400">{side.data.ratingBefore}</span>
                    <span className="mx-1.5 text-zinc-600">→</span>
                    <span className="font-bold text-white">{side.ratingDisp}</span>{' '}
                    <span
                      className={
                        side.data.delta > 0
                          ? 'font-bold text-neon-green'
                          : side.data.delta < 0
                            ? 'font-bold text-rose-400'
                            : 'text-zinc-400'
                      }
                    >
                      ({side.data.delta >= 0 ? `+${side.data.delta}` : side.data.delta})
                    </span>
                  </span>
                ) : (
                  <span className="font-mono text-xs text-zinc-500">Unrated</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Per-Problem Breakdown */}
        <div className="clip-angular-sm mt-6 overflow-hidden border border-white/10 bg-panel/80 text-left">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-white/10 font-mono text-[11px] uppercase text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Problem</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Difficulty</th>
                  <th className="px-4 py-3 text-right">You</th>
                  <th className="px-4 py-3 text-right">Opponent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 font-mono text-xs">
                {matchState.problemBreakdown?.map((row, idx) => (
                  <tr key={row.problemId}>
                    <td className="px-4 py-3 font-sans font-semibold text-white">
                      {idx + 1}. {row.title}
                    </td>
                    <td className="px-4 py-3">
                      <ClassBadge topics={row.topics || []} compact />
                    </td>
                    <td className="px-4 py-3">
                      <DifficultyIntensity difficulty={row.difficulty} points={row.points} />
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-neon-green">
                      {formatSolveMs(row.solvedAtMs?.[viewerSlot])}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-neon-purple">
                      {formatSolveMs(row.solvedAtMs?.[oppSlot])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-wrap justify-center gap-3.5">
          <Link to={`/lobby?requeue=${matchState.timeControl}`}>
            <GlowButton size="md">
              <RotateCcw className="h-4 w-4" />
              Play Again
            </GlowButton>
          </Link>
          <Link to="/lobby">
            <GlowButton variant="ghost" size="md">
              <Home className="h-4 w-4" />
              Lobby
            </GlowButton>
          </Link>
          <GlowButton
            variant="purple"
            size="md"
            onClick={() => downloadShareCard({ matchState, me, opp, headline })}
          >
            <Download className="h-4 w-4" />
            Share Card
          </GlowButton>
        </div>
      </AngularCard>
    </div>
  );
}
