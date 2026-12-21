import { getLevelInfo } from '@config/progression.js';
import { Volume2, VolumeX, Zap } from 'lucide-react';
import { getRankInfo } from '../../utils/tiers';
import Avatar from '../ui/Avatar';
import RankCrest from '../ui/RankCrest';

function formatClock(sec) {
  const s = Math.max(0, sec);
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

function NodePath({ total, solvedIndices = [], currentIdx = -1, accent = '#00ff88', reverse = false }) {
  const items = Array.from({ length: total }).map((_, idx) => idx);
  if (reverse) items.reverse();

  return (
    <div className="flex items-center">
      {items.map((idx, pos) => {
        const isSolved = solvedIndices.includes(idx);
        const isCurrent = idx === currentIdx;
        return (
          <div key={idx} className="flex items-center">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-bold transition-all"
              style={{
                borderColor: isSolved || isCurrent ? accent : 'rgba(255,255,255,0.16)',
                backgroundColor: isSolved ? `${accent}33` : isCurrent ? 'rgba(255,255,255,0.08)' : 'transparent',
                color: isSolved ? accent : isCurrent ? '#fff' : '#71717a',
                boxShadow: isSolved ? `0 0 10px ${accent}` : 'none',
              }}
            >
              {isSolved ? '✓' : idx + 1}
            </span>
            {pos < items.length - 1 && (
              <span
                className="h-0.5 w-3"
                style={{
                  backgroundColor: isSolved ? accent : 'rgba(255,255,255,0.12)',
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function InMatchHud({
  me,
  opp,
  viewerSlot,
  totalProblems,
  curIdx,
  remainingSec,
  matchState,
  soundEnabled,
  onToggleSound,
}) {
  const myScore = me.score ?? 0;
  const oppScore = opp.score ?? 0;
  const sum = myScore + oppScore;
  const myPct = sum === 0 ? 50 : Math.min(92, Math.max(8, Math.round((myScore / sum) * 100)));

  const myRank = getRankInfo(me.ratingBefore || 1200);
  const oppRank = getRankInfo(opp.ratingBefore || 1200);
  const myLv = getLevelInfo(me.xp || 0).level;
  const oppLv = getLevelInfo(opp.xp || 0).level;
  const isDangerTime = remainingSec <= 30;
  const firstBloodSlot = matchState.firstBloodSlot;

  return (
    <div className="clip-angular-sm border border-white/10 bg-surface/95 px-4 py-3 backdrop-blur-md">
      <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-3">
        {/* Player Left */}
        <div className="flex items-center gap-3">
          <Avatar
            avatarId={me.avatarId || 'bronze-01'}
            frameTier={me.frameTier || 'bronze'}
            level={myLv}
            size="sm"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-sm font-black uppercase text-white">
                {me.username}
              </span>
              <RankCrest rating={me.ratingBefore || 1200} size="xs" showPips={false} />
              <span className="font-display text-sm font-black text-neon-green">
                {myScore} PTS
              </span>
              {firstBloodSlot === viewerSlot && (
                <span className="clip-angular-sm inline-flex items-center gap-0.5 bg-amber-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                  <Zap className="h-2.5 w-2.5" /> 1ST BLOOD
                </span>
              )}
            </div>
            <div className="mt-1.5">
              <NodePath
                total={totalProblems}
                solvedIndices={me.solvedIndices}
                currentIdx={curIdx}
                accent="#00ff88"
              />
            </div>
          </div>
        </div>

        {/* Center Clock + Tug-of-War Bar */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-2.5">
            <span
              className={`font-display text-3xl font-black tracking-wider ${
                isDangerTime ? 'animate-pulse text-rose-400' : 'text-white'
              }`}
            >
              {formatClock(remainingSec)}
            </span>
            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
              className="clip-angular-sm flex h-8 w-8 items-center justify-center border border-white/10 bg-panel text-zinc-300 hover:text-white"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4 text-neon-green" /> : <VolumeX className="h-4 w-4 text-zinc-500" />}
            </button>
          </div>

          <div className="mt-1.5 w-full max-w-[230px]">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-panel ring-1 ring-white/10">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-neon-green transition-all duration-500"
                style={{ width: `${myPct}%` }}
              />
              <div
                className="h-full flex-1 bg-gradient-to-r from-neon-purple to-fuchsia-500 transition-all duration-500"
              />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[9px] uppercase tracking-widest text-zinc-500">
              <span>{matchState.timeControl}</span>
              <span>{matchState.isRated ? 'Ranked Arena' : 'Unrated Bot'}</span>
            </div>
          </div>
        </div>

        {/* Opponent Right */}
        <div className="flex items-center justify-between gap-3 md:justify-end">
          <div className="min-w-0 md:text-right">
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              {firstBloodSlot !== null && firstBloodSlot !== undefined && firstBloodSlot !== viewerSlot && (
                <span className="clip-angular-sm inline-flex items-center gap-0.5 bg-neon-purple/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-neon-purple">
                  <Zap className="h-2.5 w-2.5" /> 1ST BLOOD
                </span>
              )}
              <span className="font-display text-sm font-black text-neon-purple">
                {oppScore} PTS
              </span>
              <RankCrest rating={opp.ratingBefore || 1200} size="xs" showPips={false} />
              <span className="truncate font-display text-sm font-black uppercase text-white">
                {opp.username}
              </span>
            </div>
            <div className="mt-1.5 flex md:justify-end">
              <NodePath
                total={totalProblems}
                solvedIndices={opp.solvedIndices}
                accent={oppRank.theme.primary === '#a855f7' ? '#c084fc' : '#a855f7'}
                reverse
              />
            </div>
          </div>
          <Avatar
            avatarId={opp.avatarId || (opp.isBot ? 'platinum-03' : 'bronze-01')}
            frameTier={opp.frameTier || (opp.isBot ? 'platinum' : 'bronze')}
            level={oppLv}
            size="sm"
          />
        </div>
      </div>
    </div>
  );
}
